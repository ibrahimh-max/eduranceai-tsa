// Doubt Box — server function that answers student doubts using the
// OpenAI-compatible Lovable AI Gateway. Scoped strictly to the current
// lesson and concept. Not used to generate lessons.

import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { moderateTextDetailed } from "@/modules/shared/moderation";
import { recordModerationEvent } from "@/modules/shared/moderationLog";

// Shown when the student's own question is blocked before reaching the
// model (e.g. self-harm language) — points to a human, never attempts a
// degraded answer of its own.
const CONCERNING_INPUT_MESSAGE =
  "That sounds like something worth talking to a real person about — a parent, teacher, or school counsellor. I'm not the right place for this one, but please do reach out to them.";

// Shown when the model's own answer fails moderation.
const UNSAFE_OUTPUT_MESSAGE =
  "I'm not able to answer that one right now. Try rephrasing your question, or ask your teacher — they'll be able to help.";

const MessageSchema = z.object({
  role: z.enum(["user", "assistant"]),
  content: z.string(),
});

const InputSchema = z.object({
  lessonTitle: z.string(),
  subject: z.string(),
  concept: z.string(),
  notes: z.array(z.string()).default([]),
  question: z.string(),
  history: z.array(MessageSchema).default([]),
});

export type DoubtAnswer = { answer: string };

export const askDoubt = createServerFn({ method: "POST" })
  .validator((data: unknown) => InputSchema.parse(data))
  .handler(async ({ data }): Promise<DoubtAnswer> => {
    // Input-side gate — the student's own words never reach the model if
    // they raise a flag. Self-harm language in particular needs a human,
    // not a chatbot, so this runs before anything else, including the API
    // key check: rejecting concerning input can't depend on whether the
    // LLM is even configured.
    const inputCheck = moderateTextDetailed(data.question, { maxLength: 800 });
    if (!inputCheck.safe) {
      await recordModerationEvent({
        source: "doubt_input",
        reason: inputCheck.reason ?? "empty",
        priority: "high",
        conceptId: data.concept,
        studentInput: data.question,
      });
      return { answer: CONCERNING_INPUT_MESSAGE };
    }

    const key = process.env.LOVABLE_API_KEY;
    if (!key) throw new Error("Missing LOVABLE_API_KEY");

    const system = [
      "You are an AI tutor helping a school student with ONE specific lesson.",
      `Lesson: "${data.lessonTitle}"`,
      `Subject: ${data.subject}`,
      `Concept: ${data.concept}`,
      data.notes.length
        ? `Lesson notes:\n- ${data.notes.join("\n- ")}`
        : "",
      "Rules:",
      "- Only answer questions about the current lesson and concept.",
      "- If asked about anything unrelated, politely say it's outside this lesson and suggest the student ask their teacher.",
      "- Keep answers short (2-4 sentences), friendly and age-appropriate for grades 6-10.",
      "- Never invent facts; stick to the notes and standard curriculum for this concept.",
      "- Do not generate a full lesson or assessment.",
    ]
      .filter(Boolean)
      .join("\n");

    const messages = [
      { role: "system", content: system },
      ...data.history.slice(-6),
      { role: "user", content: data.question },
    ];

    const res = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${key}`,
      },
      body: JSON.stringify({
        model: "google/gemini-2.5-flash",
        messages,
        temperature: 0.4,
      }),
    });

    if (!res.ok) {
      const text = await res.text().catch(() => "");
      if (res.status === 429) throw new Error("Rate limit — please retry in a moment.");
      if (res.status === 402) throw new Error("AI credits exhausted. Please add credits in workspace settings.");
      throw new Error(`AI request failed (${res.status}): ${text.slice(0, 200)}`);
    }

    const json = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const answer = json.choices?.[0]?.message?.content?.trim() ?? "";
    if (!answer) {
      return { answer: "I couldn't generate an answer. Try rephrasing your question." };
    }

    // Output-side gate — the model's own words, checked before returning.
    // On failure, never return the rejected text; swap the whole answer.
    const outputCheck = moderateTextDetailed(answer, { maxLength: 1500 });
    if (!outputCheck.safe) {
      await recordModerationEvent({
        source: "doubt_output",
        reason: outputCheck.reason ?? "empty",
        priority: "normal",
        conceptId: data.concept,
        studentInput: data.question,
        rawOutput: answer,
      });
      return { answer: UNSAFE_OUTPUT_MESSAGE };
    }

    return { answer };
  });
