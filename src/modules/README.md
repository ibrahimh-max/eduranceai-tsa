# Modules

Edurance is a **Learning Diagnosis & Remediation Platform**. Feature code is
organized into modules that mirror the product workflow:

```
Login → Onboarding (Board + Grade) → Diagnostic → Report → Roadmap →
Teaching → Assessment (Retest) → Before/After Report → Parent WhatsApp
```

## Layout

- `auth/` — Login, signup, session helpers
- `onboarding/` — Board + Grade selection, student profile setup
- `diagnostic/` — Adaptive diagnostic quiz, Bloom's + concept analysis
- `teaching/` — AI teacher, simulations, lectures assigned from roadmap
- `assessment/` — Retests after teaching, quiz engine
- `reports/` — Report card, before/after comparison, roadmap view
- `parent/` — Parent-facing summary, WhatsApp report dispatch
- `admin/` — Internal dashboards, content management
- `shared/` — Cross-module components, hooks, utilities

## Rules

- Routes in `src/routes/` stay thin — import UI from a module.
- Placeholder data lives in `src/data/`. Domain types live in `src/types/`.
- Do NOT move existing files until a module owns the real replacement — the
  current screens (`src/routes/{index,diagnostic,teaching,assessment}.tsx`
  and `src/components/{diagnostic,teaching}/*`) remain the source of truth
  until each module is migrated in a follow-up.
