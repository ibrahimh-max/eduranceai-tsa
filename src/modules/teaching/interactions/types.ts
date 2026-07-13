// Teaching interactions — shared types.
// Every primitive receives an `onComplete` callback the lesson uses to
// track progress. Data shapes are intentionally simple so the Admin
// Dashboard can eventually author them without code changes.

export interface DragItem {
  id: string;
  label: string;
  /** id of the correct drop zone. */
  correctZoneId: string;
  emoji?: string;
}

export interface DropZone {
  id: string;
  label: string;
  hint?: string;
}

export interface MatchPair {
  id: string;
  left: string;
  right: string;
  leftEmoji?: string;
  rightEmoji?: string;
}

export interface SortItem {
  id: string;
  label: string;
  correctBucketId: string;
  emoji?: string;
}

export interface SortBucket {
  id: string;
  label: string;
  hint?: string;
}

export interface OrderItem {
  id: string;
  label: string;
  /** 1-based correct position in the sequence. */
  correctOrder: number;
  emoji?: string;
}

export interface FlipCard {
  id: string;
  front: string;
  back: string;
  frontEmoji?: string;
}

export interface Hotspot {
  id: string;
  label: string;
  description: string;
  /** Percent coordinates on the background placeholder (0-100). */
  x: number;
  y: number;
}

export interface InteractionCallbacks {
  onComplete?: () => void;
}
