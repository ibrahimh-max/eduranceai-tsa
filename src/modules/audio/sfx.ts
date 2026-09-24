// Short interaction effects, played through the same playAudioFile routine
// as spoken clips. Unlike spoken clips there is no speech fallback: an effect
// that can't load is simply skipped, so an interaction never waits on or is
// blocked by a sound.
//
// Effects can be switched off by the learner (the HUD's sound-effects
// toggle). That setting only affects effects — never the word audio, which is
// the learning content itself.

import { useCallback, useSyncExternalStore } from "react";
import { SFX, type SfxId } from "@/data/audio/sfx";
import { playAudioFile } from "./playFile";

const STORAGE_KEY = "edurance.sfx-enabled";
const listeners = new Set<() => void>();

function readStored(): boolean {
  try {
    return window.localStorage.getItem(STORAGE_KEY) !== "false";
  } catch {
    return true;
  }
}

let enabled = typeof window === "undefined" ? true : readStored();

export function isSfxEnabled(): boolean {
  return enabled;
}

export function setSfxEnabled(next: boolean): void {
  enabled = next;
  try {
    window.localStorage.setItem(STORAGE_KEY, String(next));
  } catch {
    /* storage unavailable (private mode etc.) — the setting still applies
       for this session */
  }
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** [enabled, setEnabled]. Renders "on" on the server so hydration never
 *  mismatches; the stored preference applies right after. */
export function useSfxEnabled(): [boolean, (next: boolean) => void] {
  const value = useSyncExternalStore(subscribe, isSfxEnabled, () => true);
  const set = useCallback((next: boolean) => setSfxEnabled(next), []);
  return [value, set];
}

/** Plays a short effect if effects are on and its file has been supplied.
 *  Fire-and-forget; never throws. */
export function playSfx(id: SfxId): void {
  if (!enabled) return;
  const effect = SFX[id];
  if (!effect?.file) return;
  void playAudioFile(`/audio/${effect.file}`, { volume: effect.volume });
}
