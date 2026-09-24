import type { EduState } from "@/modules/eduTutor";

/** Transparent Edu art (e.g. public/characters/edu/<state>.webp), per state.
 *  EMPTY: no transparent Edu assets exist in the repository as of this
 *  round — every shipped pose is a JPEG with a flat backdrop. Add an entry
 *  here as each cut-out is supplied; states without one keep using the
 *  flat-backdrop pose, composited with `mix-blend-mode: multiply`. */
export const EDU_CUTOUTS: Partial<Record<EduState, string>> = {};
