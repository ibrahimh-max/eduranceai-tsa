// Which background a learner sees on a screen. Pure and deterministic: the
// same child on the same day always gets the same image for a screen, so a
// re-render, a phase change or a remount can never re-roll it. Nothing here
// is random at call time — the variety comes from hashing the child's id and
// the day, which also means two different children land on images with no
// correlation to each other (they may match, or not; neither is engineered).

import type { ResponsiveSource } from "@/modules/learnerScene/types";
import type { SceneScreen } from "./pools";

export interface BackgroundOption {
  /** Path under public/ — the universal fallback rendition. */
  src: string;
  /** CSS object-position for the image's `object-fit: cover`. */
  position?: string;
  /** object-position on portrait screens showing the landscape art. */
  portraitPosition?: string;
  /** High-resolution renditions (see renditions.ts), when they exist. */
  sources?: readonly ResponsiveSource[];
}

export interface BackgroundSeed {
  /** Stable per-child identifier — the Supabase auth uid, which is also the
   *  student id the adaptive engine records attempts under (one account owns
   *  exactly one child profile). */
  childId: string;
  /** Local calendar day, `YYYY-MM-DD`. */
  day: string;
}

/** FNV-1a with a murmur3 finaliser: tiny, dependency-free, and well mixed, so
 *  consecutive days or near-identical ids don't map to neighbouring images. */
export function hash32(input: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return h >>> 0;
}

/** The learner's local calendar day. Local rather than UTC: "a new day" should
 *  mean the child's morning, not midnight in Greenwich. */
export function dayKey(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/** One image from `screen`'s own pool, or null when that pool is empty (the
 *  caller then keeps the scene's existing default background). The screen is
 *  part of the hash so one child's Reading pick says nothing about their Math
 *  pick, and a screen only ever indexes its own pool — never another's. */
export function selectBackground(
  screen: SceneScreen,
  seed: BackgroundSeed,
  pools: Readonly<Record<SceneScreen, readonly BackgroundOption[]>>,
): BackgroundOption | null {
  const pool = pools[screen];
  if (!pool || pool.length === 0) return null;
  return pool[hash32(`${screen}|${seed.childId}|${seed.day}`) % pool.length];
}
