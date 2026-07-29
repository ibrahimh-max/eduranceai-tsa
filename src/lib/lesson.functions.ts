// Lesson Generator — server function that produces a personalized lesson
// for the student using the OpenAI-compatible Lovable AI Gateway. Returns
// a structured list of sections so the Teaching Screen can present the
// content in short segments with typewriter + narration.

import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { moderateTextDetailed } from "@/modules/shared/moderation";
import { recordModerationEvent } from "@/modules/shared/moderationLog";
import { lookupLesson } from "@/modules/learning-plan/lesson-catalog";
import type { DiagnosticSubject } from "@/data/diagnostics";

const InputSchema = z.object({
  grade: z.string(),
  board: z.string(),
  subject: z.string(),
  concept: z.string(),
  lessonTitle: z.string(),
  weakConcepts: z.array(z.string()).default([]),
  strongConcepts: z.array(z.string()).default([]),
  overallLevel: z.string().default("needs-improvement"),
  overallPercentage: z.number().default(0),
  recommendedMinutes: z.number().default(60),
});

export interface LessonSection {
  heading: string;
  paragraphs: string[];
}

export interface GeneratedLesson {
  title: string;
  intro: string;
  sections: LessonSection[];
  takeaway: string;
}

const FALLBACK = (data: z.infer<typeof InputSchema>): GeneratedLesson => ({
  title: data.lessonTitle,
  intro: `Welcome! Today we'll learn about ${data.concept} in ${data.subject}.`,
  sections: [
    {
      heading: "What is it?",
      paragraphs: [
        `${data.concept} is an important idea in ${data.subject}.`,
        `Let's take it step by step so it becomes easy to remember.`,
      ],
    },
    {
      heading: "A simple example",
      paragraphs: [
        `Think of an everyday example around you that relates to ${data.concept}.`,
      ],
    },
  ],
  takeaway: `You now have a first understanding of ${data.concept}. Ask the AI Doubt Box anything that's still unclear.`,
});

// Maps the free-text `subject` string this function receives back to the
// catalog's subject key. Best-effort — the catalog itself always returns
// usable content for "science"/"social", and an empty-notes stub for
// "maths" (matching the rest of the app, where interactive maths teaching
// is not built yet).
function toDiagnosticSubject(subject: string): DiagnosticSubject {
  const s = subject.toLowerCase();
  if (s.includes("math")) return "maths";
  if (s.includes("science")) return "science";
  return "social";
}

/**
 * Moderation-failure fallback. Never returns the rejected LLM text —
 * swaps in the concept's human-authored catalog notes when they exist,
 * or a neutral "try again later" message when they don't.
 */
function authoredFallback(data: z.infer<typeof InputSchema>): GeneratedLesson {
  const subjectId = toDiagnosticSubject(data.subject);
  const catalog = lookupLesson(subjectId, data.concept);
  if (catalog.notes.length > 0) {
    return {
      title: data.lessonTitle,
      intro: `Let's go through ${data.concept} together, step by step.`,
      sections: [{ heading: "Key ideas", paragraphs: catalog.notes }],
      takeaway:
        catalog.reflectionPrompt ||
        `Take a moment to review ${data.concept} in your own words.`,
    };
  }
  return {
    title: data.lessonTitle,
    intro: "This lesson is being prepared. Let's try another concept for now.",
    sections: [],
    takeaway: "",
  };
}

export const generateLesson = createServerFn({ method: "POST" })
  .validator((d: unknown) => InputSchema.parse(d))
  .handler(async ({ data }): Promise<GeneratedLesson> => {
    const key = process.env.LOVABLE_API_KEY;
    if (!key) return FALLBACK(data);

    const system = [
      "You are an experienced school teacher creating a SHORT spoken lesson for ONE student.",
      "Write in a warm, conversational tone — as if teaching aloud in a classroom.",
      "Use simple, grade-appropriate vocabulary. Prefer real-life analogies.",
      "Keep every paragraph short (1–3 sentences). Avoid walls of text.",
      "Never use markdown symbols, bullet points, code blocks, LaTeX, or emojis.",
      "Return JSON only, matching the schema described in the user message.",
    ].join(" ");

    const user = [
      `Student profile:`,
      `- Grade: ${data.grade}`,
      `- Board: ${data.board}`,
      `- Subject: ${data.subject}`,
      `- Current concept to teach: ${data.concept}`,
      `- Lesson title: ${data.lessonTitle}`,
      `- Weak concepts (needs support): ${data.weakConcepts.join(", ") || "none"}`,
      `- Strong concepts: ${data.strongConcepts.join(", ") || "none"}`,
      `- Overall diagnostic level: ${data.overallLevel} (${data.overallPercentage}%)`,
      `- Recommended weekly study time: ${data.recommendedMinutes} minutes`,
      ``,
      `Generate a personalized lesson tailored to this student. Reinforce weak areas gently, and reference their strong concepts when helpful.`,
      ``,
      `Respond with STRICT JSON of the shape:`,
      `{`,
      `  "title": string,`,
      `  "intro": string,        // one friendly opening line (max 2 sentences)`,
      `  "sections": [ { "heading": string, "paragraphs": string[] } ],  // 3 to 5 sections, each with 2 to 3 short paragraphs`,
      `  "takeaway": string      // one closing line reinforcing the main idea`,
      `}`,
      ``,
      `No prose outside the JSON. No trailing commentary.`,
    ].join("\n");

    try {
      const res = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${key}`,
        },
        body: JSON.stringify({
          model: "google/gemini-2.5-flash",
          messages: [
            { role: "system", content: system },
            { role: "user", content: user },
          ],
          temperature: 0.6,
          response_format: { type: "json_object" },
        }),
      });

      if (!res.ok) {
        if (res.status === 429) throw new Error("Rate limit — please retry in a moment.");
        if (res.status === 402) throw new Error("AI credits exhausted. Please add credits in workspace settings.");
        const text = await res.text().catch(() => "");
        throw new Error(`AI request failed (${res.status}): ${text.slice(0, 200)}`);
      }

      const json = (await res.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
      };
      const content = json.choices?.[0]?.message?.content?.trim() ?? "";
      const parsed = JSON.parse(content) as Partial<GeneratedLesson>;

      const sections: LessonSection[] = Array.isArray(parsed.sections)
        ? parsed.sections
            .filter((s): s is LessonSection =>
              !!s && typeof s.heading === "string" && Array.isArray(s.paragraphs),
            )
            .map((s) => ({
              heading: s.heading,
              paragraphs: s.paragraphs.map((p) => String(p)).filter(Boolean),
            }))
        : [];

      if (sections.length === 0) return FALLBACK(data);

      const generated: GeneratedLesson = {
        title: (parsed.title as string) || data.lessonTitle,
        intro:
          (parsed.intro as string) ||
          `Let's explore ${data.concept} together.`,
        sections,
        takeaway:
          (parsed.takeaway as string) ||
          `Great job! You've completed the lesson on ${data.concept}.`,
      };

      // Moderation gate — every word the model produced, checked before any
      // of it can reach the student. On failure, swap the WHOLE response
      // for authored content; never return partial or filtered LLM text.
      const fullText = [
        generated.title,
        generated.intro,
        ...generated.sections.flatMap((s) => [s.heading, ...s.paragraphs]),
        generated.takeaway,
      ].join(" ");
      const check = moderateTextDetailed(fullText, { maxLength: 6000 });
      if (!check.safe) {
        await recordModerationEvent({
          source: "lesson",
          reason: check.reason ?? "empty",
          priority: "normal",
          conceptId: data.concept,
          rawOutput: fullText,
        });
        return authoredFallback(data);
      }

      return generated;
    } catch (err) {
      // On any failure, degrade gracefully so the UI still works.
      if (err instanceof Error && /credits|Rate limit/.test(err.message)) throw err;
      return FALLBACK(data);
    }
  });
