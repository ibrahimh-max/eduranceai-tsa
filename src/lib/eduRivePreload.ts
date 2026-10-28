// Gets Edu's live animation (Rive) ready sooner: the animation file and the
// Rive runtime's WebAssembly are preloaded from the document head (and the
// preload is made sure of once when the app mounts), so they are already
// downloading by the time the Edu component asks for them. Nothing about how
// Edu renders changes; learnerScene/EduRiveClient still loads both itself.

import riveWasmUrl from "@rive-app/canvas/rive.wasm?url";

/** Must stay equal to EDU_RIVE_ASSET (learnerScene/eduRiveContract), which is
 *  not imported here so the root bundle does not pull in Edu's modules. */
export const EDU_RIVE_FILE_URL = "/animations/edu/edu-tutor.riv";
/** The same URL EduRiveClient hands to RuntimeLoader.setWasmUrl. */
export const EDU_RIVE_WASM_URL: string = riveWasmUrl;

/** <link rel="preload"> entries for the root head. `crossOrigin` makes the
 *  request mode match the runtime's own fetch(), so the browser reuses it.
 *  `fetchPriority: "low"`: on a slow connection these 4.7 MB must not hold
 *  up the page's own scripts (measured: at high priority the page booted
 *  later and Edu was ready no sooner). */
export function eduRivePreloadLinks() {
  return [
    {
      rel: "preload",
      as: "fetch",
      href: EDU_RIVE_FILE_URL,
      crossOrigin: "anonymous" as const,
      fetchPriority: "low" as const,
    },
    {
      rel: "preload",
      as: "fetch",
      href: EDU_RIVE_WASM_URL,
      type: "application/wasm",
      crossOrigin: "anonymous" as const,
      fetchPriority: "low" as const,
    },
  ];
}

let warmed = false;

/** One-time warm-up when the app mounts, so both files are downloading even
 *  if the head links were not rendered (e.g. a page served from an old shell).
 *  It makes sure the preload links exist rather than calling fetch() itself:
 *  measured on a throttled phone-like connection, a fetch() here consumed the
 *  preload and the runtime's own request, arriving while it was still
 *  downloading, fetched both files a second time (4.7 MB). A preload link
 *  leaves the in-flight download for the runtime to pick up. Browsers without
 *  preload support get a plain fetch() instead. No-op on the server and after
 *  the first call; never throws. */
export function warmEduRive(
  doc: Document | undefined = typeof document === "undefined" ? undefined : document,
  fetchImpl: typeof fetch | undefined = globalThis.fetch,
): void {
  if (warmed || typeof window === "undefined" || !doc) return;
  warmed = true;
  try {
    const probe = doc.createElement("link");
    const canPreload = Boolean(probe.relList?.supports?.("preload"));
    for (const link of eduRivePreloadLinks()) {
      if (doc.head.querySelector(`link[rel="preload"][href="${link.href}"]`)) continue;
      if (canPreload) {
        const el = doc.createElement("link");
        el.rel = link.rel;
        el.as = link.as;
        el.href = link.href;
        el.crossOrigin = link.crossOrigin;
        el.setAttribute("fetchpriority", link.fetchPriority);
        if ("type" in link && link.type) el.type = link.type;
        doc.head.appendChild(el);
      } else if (typeof fetchImpl === "function") {
        void fetchImpl(link.href, { credentials: "same-origin" })
          .then((res) => (res.ok ? res.arrayBuffer() : undefined))
          .catch(() => {});
      }
    }
  } catch {
    /* a failing warm-up only means Edu loads as before */
  }
}

/** Tests only. */
export function resetEduRiveWarmupForTests(): void {
  warmed = false;
}
