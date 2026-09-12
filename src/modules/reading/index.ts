// Reading Practice — content registry barrel. Consumers (the /reading
// route, progress helpers) import from here, never from data/* directly —
// same convention as modules/content/index.ts. A future backend/CMS can
// replace the data/* files without touching any of this module's callers.

export type { ReadingItem, ReadingItemAudio, ReadingItemType } from "./types";

import type { ReadingItem, ReadingItemType } from "./types";
import { letterItems } from "./data/letters";
import { lowercaseItems } from "./data/lowercase";
import { numberItems } from "./data/numbers";
import { soundItems } from "./data/sounds";
import { blendItems } from "./data/blends";
import { wordItems } from "./data/words";
import { sentenceItems } from "./data/sentences";

/** Fixed progression order of stages — A→Z, then 0–9, then words. */
export const READING_STAGES: readonly ReadingItemType[] = [
  "letter",
  "number",
  "sound",
  "blend",
  "word",
  "sentence",
] as const;

const ALL_ITEMS: ReadingItem[] = [
  ...letterItems,
  ...lowercaseItems,
  ...numberItems,
  ...soundItems,
  ...blendItems,
  ...wordItems,
  ...sentenceItems,
].sort((a, b) => a.order - b.order);

/** The whole progression, in order. */
export function getReadingItems(): ReadingItem[] {
  return ALL_ITEMS;
}

export function getReadingItemsByType(type: ReadingItemType): ReadingItem[] {
  return ALL_ITEMS.filter((item) => item.type === type);
}

export function getReadingItemById(id: string): ReadingItem | null {
  return ALL_ITEMS.find((item) => item.id === id) ?? null;
}

export function getFirstReadingItem(): ReadingItem | null {
  return ALL_ITEMS[0] ?? null;
}

/** The item that comes after `id` in the fixed progression, or null once
 *  `id` is the last item (the whole registry is complete). */
export function getNextReadingItem(id: string): ReadingItem | null {
  const index = ALL_ITEMS.findIndex((item) => item.id === id);
  if (index === -1 || index === ALL_ITEMS.length - 1) return null;
  return ALL_ITEMS[index + 1];
}
