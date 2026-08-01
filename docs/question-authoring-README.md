# Question authoring — how to fill the template

`question-authoring-template.csv` (same folder) is the intake sheet for
new question-bank content. Copy it, keep the header row and the 3 example
rows at the top for reference, delete them (or leave them — the
ingestion script ignores rows whose exact question text already exists),
and add one row per new question below.

## The one rule that matters

**Every wrong option (`option_a`..`option_d` that isn't the
`correct_option`) must be a specific, named error a real student makes —
never a random plausible-looking answer.**

Compare:

- ❌ Filler wrong answer: an option that's just "obviously wrong" to
  anyone who knows the topic, with no diagnostic value.
- ✅ Named misconception: an option a student would pick *because of* a
  specific, identifiable mistake — the wrong formula, an inverted
  relationship, a step skipped, the wrong operation applied.

This matters because the platform's whole diagnostic model depends on it:
when a student picks a wrong option, the app looks up
`misconception_a`..`misconception_d` for the option they picked and tells
them (and the parent report) *exactly what went wrong* — not just "that's
incorrect." A filler wrong answer produces a useless, generic "not quite,
try again" instead of a targeted explanation. See the 3 worked examples in
the template — each wrong option's misconception text names the precise
error (e.g. "Student inverted the relation, doubling R instead of halving
it," not "this is the wrong formula").

## Column reference

| Column | What goes here |
|---|---|
| `board` | `SSC` or `CBSE` — must match an existing board folder. |
| `grade` | `6`–`10`. |
| `subject` | `Mathematics`, `Physical_Science`, `Biological_Science`, or `Social_Studies`. |
| `tier` | `1` (Foundation), `2` (Bridge), or `3` (Current grade level). |
| `concept_slug` | The concept's internal slug (e.g. `mensuration`, `light_reflection`). Run `node scripts/question-coverage.ts` to see the exact slugs that need more questions — use one of those, don't invent a new one. |
| `chapter` | The question's chapter, **verbatim** (e.g. `Mensuration`, `Indian Rivers & Water Resources`). Only TS SSC Grade 10 has an authoritative chapter list today (`CHAPTER_LISTS` in `scripts/lib/questionBank.ts`) — for that board/grade the value must exactly match one of that subject's chapters or the row is rejected. For every other board/grade, leave this blank until its chapter list is supplied. |
| `btl_level` | Bloom's Taxonomy level: `Remember`, `Understand`, `Apply`, `Analyze`, `Evaluate`, or `Create`. |
| `question_text` | The question itself. |
| `option_a`–`option_d` | The four answer choices, in order. |
| `correct_option` | Which letter (`a`–`d`) is correct. |
| `misconception_a`–`misconception_d` | For the correct option: write `correct` (or leave a short note — it's not validated). For every wrong option: a plain-English sentence naming the specific error a student who picked it made. **Cannot be blank for a wrong option — the ingestion script rejects the row.** |

## Before you submit

- Every question needs exactly 4 options and exactly one `correct_option`.
- Run `node scripts/question-coverage.ts` first to get the current
  under-3 commissioning list, grouped by board/grade/subject — that's
  your worklist.
- Save your filled sheet as its own CSV (don't overwrite the template)
  and hand it to whoever runs `node scripts/ingest-questions.ts
  your-file.csv`. Bad rows are reported with the row number and reason
  and skipped — nothing is written for a row that fails validation, and
  one bad row never blocks the good ones around it.
