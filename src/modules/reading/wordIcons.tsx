// A small, honest icon set for Reading's word/letter cards — "honest"
// meaning: only items with a genuinely appropriate lucide-react icon are
// mapped, everything else resolves to null and the card renders with no
// icon rather than a misleading or invented one. Checked lucide-react's
// own export list before mapping each entry (see docs for the exact
// coverage) rather than assuming a name exists.
//
// Letters map to the classic phonics example word for that letter
// (A -> Apple, C -> Cat, ...), which is a widely-understood convention for
// early readers, not an invented one.

import {
  Apple,
  Bird,
  Box,
  Bus,
  Cat,
  CupSoda,
  Dog,
  Egg,
  Fan,
  Fish,
  Footprints,
  Grape,
  HardHat,
  House,
  Leaf,
  Moon,
  Nut,
  PiggyBank,
  Rainbow,
  ShoppingBag,
  Sun,
  Umbrella,
  Van,
  Watch,
  type LucideIcon,
} from "lucide-react";
import type { ReadingItem } from "./types";

// word -> icon. "hat"/"pig"/"hen"/"run" use the closest available lucide
// icon (a hard hat, a piggy bank, a generic bird, footprints) rather than a
// literal match that doesn't exist in the library. "red", "log", and "mat"
// have no reasonable icon and are intentionally left out.
const WORD_ICONS: Record<string, LucideIcon> = {
  cat: Cat,
  sun: Sun,
  dog: Dog,
  hat: HardHat,
  pig: PiggyBank,
  bus: Bus,
  cup: CupSoda,
  box: Box,
  hen: Bird,
  run: Footprints,
  bag: ShoppingBag,
  fan: Fan,
};

// letter -> classic phonics example icon. Letters with no matching lucide
// icon (B, I, J, K, O, P, Q, T, Y, Z) are intentionally left out — the card
// works fine without one.
const LETTER_ICONS: Record<string, LucideIcon> = {
  a: Apple,
  c: Cat,
  d: Dog,
  e: Egg,
  f: Fish,
  g: Grape,
  h: House,
  l: Leaf,
  m: Moon,
  n: Nut,
  r: Rainbow,
  s: Sun,
  u: Umbrella,
  v: Van,
  w: Watch,
  x: Box,
};

/** Returns the icon for this item's word/letter, or null to degrade
 *  gracefully — never blocks the card. Only "word" and "letter" item types
 *  are covered; numbers/sounds/blends/sentences always return null. */
export function iconForReadingItem(item: ReadingItem): LucideIcon | null {
  const key = item.label.toLowerCase();
  if (item.type === "word") return WORD_ICONS[key] ?? null;
  if (item.type === "letter") return LETTER_ICONS[key] ?? null;
  return null;
}
