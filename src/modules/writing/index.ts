// Writing Practice — content registry barrel. Consumers import from here,
// never from data/* directly — same convention as modules/reading/index.ts
// and modules/content/index.ts.

export type { WritingItem, WritingStroke, CharacterKind } from "./types";

import type { WritingItem } from "./types";
import { letterItems } from "./data/letters";
import { numberItems } from "./data/numbers";

const ALL_ITEMS: WritingItem[] = [...letterItems, ...numberItems].sort(
  (a, b) => a.order - b.order,
);

/** The whole progression, in order. */
export function getWritingItems(): WritingItem[] {
  return ALL_ITEMS;
}

export function getWritingItemById(id: string): WritingItem | null {
  return ALL_ITEMS.find((item) => item.id === id) ?? null;
}

/** The item that comes after `id` in the fixed progression, or null once
 *  `id` is the last item (the whole registry is complete). */
export function getNextWritingItem(id: string): WritingItem | null {
  const index = ALL_ITEMS.findIndex((item) => item.id === id);
  if (index === -1 || index === ALL_ITEMS.length - 1) return null;
  return ALL_ITEMS[index + 1];
}
