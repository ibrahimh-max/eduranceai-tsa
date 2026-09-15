// Writing Practice — content registry barrel. Consumers import from here,
// never from data/* directly — same convention as modules/reading/index.ts
// and modules/content/index.ts.

export type { WritingItem, WritingStroke, CharacterKind } from "./types";

import type { WritingItem } from "./types";
import { letterItems } from "./data/letters";
import { numberItems } from "./data/numbers";
import type { WritingActivityType } from "@/modules/adaptive/types";

const BASE_ITEMS = [...letterItems, ...numberItems].sort((a, b) => a.order - b.order);
const LEVELS: Array<{
  suffix: string;
  supportLevel: NonNullable<WritingItem["supportLevel"]>;
  activityType: WritingActivityType;
  guideOpacity: number;
  showStartHint: boolean;
}> = [
  {
    suffix: "",
    supportLevel: "trace",
    activityType: "writing_trace",
    guideOpacity: 1,
    showStartHint: false,
  },
  {
    suffix: "-faded",
    supportLevel: "faded",
    activityType: "writing_faded_guide",
    guideOpacity: 0.42,
    showStartHint: false,
  },
  {
    suffix: "-guided",
    supportLevel: "guided",
    activityType: "writing_guided_formation",
    guideOpacity: 0.12,
    showStartHint: true,
  },
  {
    suffix: "-independent",
    supportLevel: "independent",
    activityType: "writing_independent_formation",
    guideOpacity: 0,
    showStartHint: false,
  },
];

function transformedPath(path: string, xScale: number, xOffset: number): string {
  let coordinate = 0;
  return path.replace(/-?\d*\.?\d+/g, (token) => {
    const value = Number(token);
    const transformed = coordinate++ % 2 === 0 ? value * xScale + xOffset : value * 0.8 + 10;
    return String(Math.round(transformed * 100) / 100);
  });
}

function wordItem(word: string, order: number): WritingItem {
  const parts = [...word].map((letter) =>
    BASE_ITEMS.find((item) => item.kind === "letter" && item.label === letter)!,
  );
  return {
    id: `word-${word.toLowerCase()}`,
    skillId: `writing.word.${word.toLowerCase()}`,
    prerequisiteSkillIds: [...new Set(parts.map((part) => part.skillId))],
    kind: "word",
    label: word,
    order,
    supportLevel: "word_copy",
    activityType: "writing_word_copy",
    difficultyLevel: 6,
    guideOpacity: 0.18,
    showStartHint: true,
    strokes: parts.flatMap((part, index) =>
      part.strokes.map((stroke) => ({
        path: transformedPath(stroke.path, 0.28, 2 + index * 33),
      })),
    ),
  };
}

const ALL_ITEMS: WritingItem[] = [
  ...BASE_ITEMS.flatMap((item, itemIndex) =>
    LEVELS.map((level, levelIndex) => ({
      ...item,
      ...level,
      id: `${item.id}${level.suffix}`,
      order: itemIndex * 50 + levelIndex * 10 + 10,
      difficultyLevel: levelIndex + (item.kind === "number" ? 2 : 1),
    })),
  ),
  wordItem("CAT", BASE_ITEMS.length * 50 + 10),
  wordItem("DOG", BASE_ITEMS.length * 50 + 20),
  wordItem("SUN", BASE_ITEMS.length * 50 + 30),
];

/** The whole progression, in order. */
export function getWritingItems(): WritingItem[] {
  return ALL_ITEMS;
}

export function getWritingItemById(id: string): WritingItem | null {
  return ALL_ITEMS.find((item) => item.id === id) ?? null;
}

export function getWritingItemBySkillAndSupport(
  skillId: WritingItem["skillId"],
  supportLevel: NonNullable<WritingItem["supportLevel"]>,
): WritingItem | null {
  return (
    ALL_ITEMS.find((item) => item.skillId === skillId && item.supportLevel === supportLevel) ?? null
  );
}

/** The item that comes after `id` in the fixed progression, or null once
 *  `id` is the last item (the whole registry is complete). */
export function getNextWritingItem(id: string): WritingItem | null {
  const index = ALL_ITEMS.findIndex((item) => item.id === id);
  if (index === -1 || index === ALL_ITEMS.length - 1) return null;
  return ALL_ITEMS[index + 1];
}
