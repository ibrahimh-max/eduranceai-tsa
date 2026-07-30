# Phase 6 — SSC Grade 10 Mathematics prerequisite map

`src/data/prerequisites/ssc_grade10_math.json` is the first real prerequisite
dependency map in the codebase. Every concept slug in it already exists in
`src/data/question-bank/**/Mathematics/*.json` — none were invented, per
instruction. This doc records what was substituted and why, and the
cross-validation results against `conceptDictionary.ts`.

## Slug substitutions against the requested chains

None of the 18 concept names in the original 6 chains exist verbatim as
slugs in the SSC question bank (the bank uses shorter/differently-worded
slugs, and several requested concepts collapse onto the same real slug).
Every substitution below keeps the *prerequisite direction* requested —
only the slug name and, in three cases, the node count changed.

| Requested | Real slug used | Why |
|---|---|---|
| `fractions_basic` | `fractions_basic` | Exact match. |
| `ratios_basic` | `fractions_operations` | No SSC slug for ratios exists. CBSE's bank has `ratio_basics`, but this is an SSC-only map, so I bridged with SSC's own next real step after fractions instead of borrowing from another board. |
| `percentage_intro` | `percentage` | CBSE has `percentage_intro`; SSC only tags this concept as `percentage`. |
| `integers_basic` | `integers` | No `_basic` suffix variant exists; `integers` is the real slug (SSC Grade 7–8). |
| `linear_equation_one_step` | `simple_equations` | Closest real match — SSC Grade 7 `simple_equations` is literally "Solving simple linear equations." |
| `linear_equation_two_step` | `linear_equations` | **Collapsed.** No distinct "two-step" slug exists. SSC Grade 8's `linear_equations` ("Solving linear equations") is the real next step after `simple_equations`. |
| `simultaneous_equations` | `linear_equations` | **Collapsed into the same node as above.** SSC Grade 9 tags "Solving simultaneous linear equations" under the *same* `linear_equations` slug as Grade 8's basic linear equations and Grade 10's "Pair of linear equations in two variables." The bank does not distinguish these by slug, so the 4-concept requested chain becomes a 3-node real chain: `integers → simple_equations → linear_equations`. |
| `number_sense` | `number_sense` | Exact match. |
| `hcf_lcm_relationship` | `lcm_hcf` | Real slug reverses the word order; SSC Grade 10's `lcm_hcf` description is verbatim "Relationship between HCF, LCM and the product of two numbers." |
| `algebraic_expressions` | `algebraic_expressions` | Exact match. |
| `polynomials_basic` | `algebra_basics` | No `_basic` suffix on `polynomials` exists. SSC Grade 9's `algebra_basics` slug is, confusingly, described as "Polynomial basics" — a mismatch between the slug name and its own description that's worth cleaning up in the bank itself, but it's the closest real match. |
| `quadratic_equations_factoring` | `quadratic_equations` | No `_factoring` variant; SSC Grade 10's `quadratic_equations` ("Discriminant and the nature of roots") is the only quadratics slug. |
| `coordinate_geometry_basics` | `coordinate_geometry` | No `_basics` suffix variant. |
| `distance_formula` | `coordinate_geometry` | **Collapsed into the same node as above.** "Distance formula" is a *description* under the `coordinate_geometry` slug (SSC Grades 9 and 10 both), not a separate slug. |
| `midpoint_formula` | *(omitted)* | **No matching slug anywhere in the bank, on any board or grade.** Per instruction not to invent slugs, this link was dropped rather than fabricated — `coordinate_geometry` has no third downstream node in this map. |
| `geometry_similar_triangles` | `triangles` | SSC Grade 10's `triangles` slug is literally "Areas of similar triangles." |
| `geometry_scale_factor` | *(omitted / collapsed into `triangles`)* | No slug for "scale factor" exists anywhere in the bank. |
| `geometry_areas_ratio` | `triangles` | **Same real slug as `geometry_similar_triangles`** — the bank has one `triangles` tag for this whole area, not three. All three requested nodes in this chain collapse to a single real concept. |

Net result: 18 requested concepts → **15 real nodes** (3 pairs collapsed
onto a shared slug, 1 link dropped for having no real slug at all).

### A secondary data-quality note (not requested, but adjacent)

While extracting slugs I found **three near-duplicate geometry slugs** in
the bank: `geometry_basic` (singular, Grade 6), `geometry_basics` (plural,
Grades 8–9), and `basic_geometry` (reversed word order, Grade 7) — three
different slugs for what reads as the same underlying concept. I used
`geometry_basic` (the earliest-tagged, Grade 6) as the shared root for both
`coordinate_geometry` and `triangles` in this map. Consolidating these
three into one slug is a question-bank cleanup task, not something this
map can fix on its own.

## Cross-validation: `conceptDictionary.ts` vs. the question bank

Checked every Mathematics slug used anywhere in the bank (SSC + CBSE, all
grades — 49 distinct slugs) against every Mathematics entry in
`conceptDictionary.ts` (48 entries):

- **Bank slugs with no dictionary entry:** `time` (SSC Grade 6, "Reading
  and writing time"). One gap — will render via the title-case fallback
  today rather than a proper display name.
- **Dictionary entries with no matching question:** none. Every
  Mathematics entry in the dictionary is backed by at least one real
  question.

This is a materially better result than the general audit's concern that
`skill_category` "may drift from the 445 actual concept slugs" — for
Mathematics specifically, the dictionary and the bank are in sync except
for the single `time` gap above.

## Node fields

Each of the 15 nodes carries `displayName` / `skillCategory` copied
directly from the matching `conceptDictionary.ts` entry (not reinvented),
plus `gradeBand` from the question bank's own `grade_band` tagging at that
concept's earliest appearance, and `prerequisites[]` reflecting the
chain direction requested.
