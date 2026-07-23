import { concepts } from "@/modules/content";

const BLOCKED = /(?:\bfuck|shit|bitch|damn|crap|ass|bastard|cunt|<script|javascript:|onload=|onerror=|https?:\/\/|ftp:\/\/)/i;

interface ModerationContext {
  studentName?: string;
  expectedPercentages?: number[];
  conceptName?: string;
}

/**
 * Moderates any AI generated text.
 * Returns true if the text is safe and accurate.
 * Returns false if it fails validation (contains profanity, script tags, URL, hallucinated concept, or mismatching stats).
 */
export function moderateText(text: string, context?: ModerationContext): boolean {
  const s = text.replace(/\s+/g, " ").trim();
  if (!s || s.length > 250) return false;
  
  // 1. Unsafe patterns, profanity, script tags, links
  if (BLOCKED.test(s)) return false;

  // 2. Hallucinated concept check
  if (context?.conceptName) {
    const exists = concepts.some(
      (c) => c.name.toLowerCase() === context.conceptName!.toLowerCase()
    );
    if (!exists) return false;
  }

  // 3. Fabricated performance explanations check
  const percentageMatches = s.match(/\b\d+%/g);
  if (percentageMatches && context?.expectedPercentages) {
    for (const match of percentageMatches) {
      const numValue = parseInt(match, 10);
      if (!context.expectedPercentages.includes(numValue)) {
        return false;
      }
    }
  }

  return true;
}
