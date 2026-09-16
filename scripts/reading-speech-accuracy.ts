// Internal-only accuracy report for the Child Speech Recognition System.
// See docs/CHILD_SPEECH_RECOGNITION_SYSTEM.md for why this exists as a
// script an admin runs, not a UI feature: no parent/teacher ever sees a
// number from this, and reading_unmatched_transcript_log alone cannot
// produce an accuracy figure (it only has a numerator — mismatches — with
// no denominator). This script reads the full attempt ledger
// (learning_attempts) for the denominator, and the unmatched-transcript
// log for the specific mismatch detail.
//
// Requires SUPABASE_SERVICE_ROLE_KEY (see .env.example) because both
// tables' RLS policies correctly refuse this to the app's normal client
// key — learning_attempts is scoped to auth.uid(), and
// reading_unmatched_transcript_log has no select policy at all. An
// aggregate cross-user report is an admin operation.
//
// Usage:
//   SUPABASE_SERVICE_ROLE_KEY=... node scripts/reading-speech-accuracy.ts
//   SUPABASE_SERVICE_ROLE_KEY=... node scripts/reading-speech-accuracy.ts --since 2026-09-15

import { createClient } from "@supabase/supabase-js";

function argValue(flag: string): string | undefined {
  const i = process.argv.indexOf(flag);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

const READING_PRONUNCIATION_ACTIVITY_TYPES = new Set([
  "reading_pronunciation",
  "listen_and_repeat",
  "speak_symbol",
  "speak_word",
  "simple_sentence_reading",
]);

// Defaults to the day the Sarvam MIME upload fix shipped (d66e3b5) —
// attempts before this were rejected by an upload-format bug, not a
// recognition-accuracy problem, and would understate real accuracy.
const DEFAULT_SINCE = "2026-09-15T00:00:00.000Z";

interface AttemptRow {
  outcome: string;
  success: boolean | null;
  activity_type: string;
  completed_at: string;
}

interface UnmatchedRow {
  item_id: string;
  transcript: string;
}

async function main() {
  const url = process.env.VITE_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) {
    console.error(
      "VITE_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are both required. " +
        "The service role key is intentionally NOT the app's normal client key — " +
        "see this script's header comment and .env.example.",
    );
    process.exit(1);
  }

  const since = argValue("--since") ?? DEFAULT_SINCE;
  if (!Number.isFinite(Date.parse(since))) {
    console.error(`--since is not a valid date: ${since}`);
    process.exit(1);
  }

  const supabase = createClient(url, serviceKey, { auth: { persistSession: false } });

  const { data: attempts, error: attemptsError } = await supabase
    .from("learning_attempts")
    .select("outcome, success, activity_type, completed_at")
    .eq("domain", "reading")
    .gte("completed_at", since)
    .returns<AttemptRow[]>();
  if (attemptsError) {
    console.error("Failed to read learning_attempts:", attemptsError.message);
    process.exit(1);
  }

  const pronunciation = (attempts ?? []).filter((a) =>
    READING_PRONUNCIATION_ACTIVITY_TYPES.has(a.activity_type),
  );

  const total = pronunciation.length;
  const technicalFailure = pronunciation.filter((a) => a.outcome === "technical_failure").length;
  const unmeasured = pronunciation.filter((a) => a.outcome === "unmeasured").length;
  const measured = pronunciation.filter(
    (a) => a.outcome !== "technical_failure" && a.outcome !== "unmeasured",
  );
  const matched = measured.filter((a) => a.success === true).length;
  const mismatched = measured.filter((a) => a.success === false).length;

  console.log(`Reading speech recognition — attempts since ${since}`);
  console.log("");
  console.log(`Total reading-pronunciation attempts: ${total}`);
  console.log(
    `  Technical failures (mic/upload/Sarvam call itself): ${technicalFailure}` +
      (total ? ` (${((technicalFailure / total) * 100).toFixed(1)}%)` : ""),
  );
  console.log(
    `  Unmeasured (manual "I said it" fallback, not a real STT attempt): ${unmeasured}` +
      (total ? ` (${((unmeasured / total) * 100).toFixed(1)}%)` : ""),
  );
  console.log(`  Measured attempts (a real transcript was evaluated): ${measured.length}`);
  if (measured.length > 0) {
    console.log(
      `    Matched target: ${matched} (${((matched / measured.length) * 100).toFixed(1)}%)`,
    );
    console.log(
      `    Did not match target: ${mismatched} (${((mismatched / measured.length) * 100).toFixed(1)}%)`,
    );
  }
  console.log("");

  if (total < 30) {
    console.log(
      `Only ${total} attempts since ${since} — not enough real usage yet to say anything ` +
        "meaningful about accuracy. Re-run this once more usage has accumulated rather than " +
        "reading anything into these numbers now.",
    );
    console.log("");
  }

  const { data: unmatched, error: unmatchedError } = await supabase
    .from("reading_unmatched_transcript_log")
    .select("item_id, transcript")
    .gte("created_at", since)
    .returns<UnmatchedRow[]>();
  if (unmatchedError) {
    console.error("Failed to read reading_unmatched_transcript_log:", unmatchedError.message);
    process.exit(1);
  }

  const byItem = new Map<string, string[]>();
  for (const row of unmatched ?? []) {
    const list = byItem.get(row.item_id) ?? [];
    list.push(row.transcript);
    byItem.set(row.item_id, list);
  }

  console.log(`Mismatched transcripts logged since ${since}: ${unmatched?.length ?? 0}`);
  if (byItem.size > 0) {
    console.log("Most-mismatched items (item_id: count, sample transcripts):");
    const sorted = [...byItem.entries()].sort((a, b) => b[1].length - a[1].length).slice(0, 15);
    for (const [itemId, transcripts] of sorted) {
      const sample = [...new Set(transcripts)].slice(0, 5).join(", ");
      console.log(`  ${itemId}: ${transcripts.length} (${sample})`);
    }
  }
}

void main();
