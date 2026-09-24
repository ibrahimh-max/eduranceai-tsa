/** Illustration keys that have a supplied asset at
 *  public/illustrations/<key>.webp. EMPTY: no illustrations exist yet.
 *  Declared explicitly (rather than probed) so a missing illustration costs
 *  zero requests and zero console 404s — add a key here when its file lands.
 *  Anything not listed is omitted gracefully; the board simply shows the
 *  word alone. */
const SUPPLIED_ILLUSTRATIONS = new Set<string>([]);

export function illustrationSrc(key: string | undefined): string | null {
  if (!key) return null;
  const normalized = key.trim().toLowerCase();
  return SUPPLIED_ILLUSTRATIONS.has(normalized) ? `/illustrations/${normalized}.webp` : null;
}
