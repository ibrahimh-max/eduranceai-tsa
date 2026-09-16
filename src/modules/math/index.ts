// Number Recognition & Counting — content registry barrel. Consumers (the
// /math route, progress helpers) import from here, never from data/*
// directly — same convention as modules/reading/index.ts and
// modules/writing/index.ts.

export type { MathItem, MathItemKind, MathResponseMode, MathQuantityVisual } from "./types";

import type { MathItem } from "./types";
import { numberItems } from "./data/numbers";

const ALL_ITEMS: MathItem[] = [...numberItems].sort((a, b) => a.order - b.order);

/** The whole progression, in order. */
export function getMathItems(): MathItem[] {
  return ALL_ITEMS;
}

export function getMathItemById(id: string): MathItem | null {
  return ALL_ITEMS.find((item) => item.id === id) ?? null;
}

export function getFirstMathItem(): MathItem | null {
  return ALL_ITEMS[0] ?? null;
}

/** The item that comes after `id` in the fixed progression, or null once
 *  `id` is the last item (the whole registry is complete). */
export function getNextMathItem(id: string): MathItem | null {
  const index = ALL_ITEMS.findIndex((item) => item.id === id);
  if (index === -1 || index === ALL_ITEMS.length - 1) return null;
  return ALL_ITEMS[index + 1];
}
