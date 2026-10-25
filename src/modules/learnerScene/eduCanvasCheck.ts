// Can this browser run the Rive Edu at all? When it can't, the static pose is
// used from the start (G6, launch fixes). A canvas that can't be drawn would
// otherwise show as an empty or black rectangle.
//
// Reading the canvas's pixels to spot a black box was tried and dropped: a
// working Rive canvas reads back as solid black in Chromium, so it would have
// replaced a healthy animation with the still pose on every device.

/** WebAssembly and a 2D canvas are both needed by the Rive runtime. */
export function riveSupported(): boolean {
  try {
    if (typeof window === "undefined" || typeof document === "undefined") return false;
    if (typeof WebAssembly !== "object" || typeof WebAssembly.instantiate !== "function") return false;
    return Boolean(document.createElement("canvas").getContext("2d"));
  } catch {
    return false;
  }
}
