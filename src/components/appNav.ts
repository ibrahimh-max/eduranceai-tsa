// The authenticated shell's navigation model, kept out of AppLayout.tsx so
// that file only exports components (Fast Refresh warns otherwise).
//
// Grouping is the only thing that changed from the previous flat list — every
// route and label is as it was:
//
//   LEARN   Dashboard · Reading · Writing · Numbers
//   PLAN    Diagnostic · Next Up · Roadmap
//   FAMILY  Parents
//
// `/queue` is "Roadmap": it is the diagnostic-driven roadmap, its page title
// is "Personalized Learning Roadmap", and every in-app link to it already
// says "Roadmap" (report.tsx, assessment.tsx, teaching.tsx). `/roadmap` is
// "Next Up": it is the literacy next-step view whose own heading reads
// "{child}'s learning plan".

import {
  BookOpen,
  Calculator,
  Compass,
  HeartHandshake,
  LayoutDashboard,
  PenLine,
  Stethoscope,
  Target,
} from "lucide-react";
import type { ComponentType } from "react";

export type NavTo =
  | "/dashboard"
  | "/reading"
  | "/writing"
  | "/math"
  | "/diagnostic"
  | "/roadmap"
  | "/queue"
  | "/parent";

export interface NavItem {
  to: NavTo;
  label: string;
  hint: string;
  icon: ComponentType<{ className?: string; strokeWidth?: number }>;
}

export interface NavGroup {
  id: "learn" | "plan" | "family";
  label: string;
  items: NavItem[];
}

export const NAV_GROUPS: NavGroup[] = [
  {
    id: "learn",
    label: "Learn",
    items: [
      { to: "/dashboard", label: "Dashboard", hint: "Your learning home", icon: LayoutDashboard },
      { to: "/reading", label: "Reading", hint: "Letters, words, sentences", icon: BookOpen },
      { to: "/writing", label: "Writing", hint: "Trace and form letters", icon: PenLine },
      { to: "/math", label: "Numbers", hint: "Count and recognise numbers", icon: Calculator },
    ],
  },
  {
    id: "plan",
    label: "Plan",
    items: [
      { to: "/diagnostic", label: "Diagnostic", hint: "Find learning gaps", icon: Stethoscope },
      { to: "/roadmap", label: "Next Up", hint: "What to practise next", icon: Compass },
      { to: "/queue", label: "Roadmap", hint: "Your personalised roadmap", icon: Target },
    ],
  },
  {
    id: "family",
    label: "Family",
    items: [
      { to: "/parent", label: "Parents", hint: "Progress for grown-ups", icon: HeartHandshake },
    ],
  },
];

/** Dashboard also owns "/" so the shell highlights it on the index route. */
export function isActivePath(pathname: string, to: string): boolean {
  if (to === "/dashboard") return pathname === "/dashboard" || pathname === "/";
  return pathname === to || pathname.startsWith(`${to}/`);
}
