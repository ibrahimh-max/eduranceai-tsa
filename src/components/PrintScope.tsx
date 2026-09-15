// The app's one print-to-PDF mechanism, extracted from the diagnostic report's
// "Share with My Teacher" so both tracks share it instead of restating the
// same stylesheet. There is no PDF library: the browser's own print dialog
// produces the PDF, and this only narrows what the printed page contains.
//
// How it works: everything in the document is made invisible for print, then
// this subtree is made visible again and pulled to the top of the page. It is
// `visibility`, not `display`, so the hidden content still collapses out of
// the printed flow without reflowing the scope itself.

import type { ReactNode } from "react";

/** Interpolated into a stylesheet, so it must be a plain CSS identifier —
 *  never a value derived from user or server data. */
const SAFE_ID = /^[a-z][a-z0-9-]*$/;

export function PrintScope({
  id,
  children,
  className = "",
  onScreen = "visible",
}: {
  id: string;
  children: ReactNode;
  className?: string;
  /** "hidden" keeps the scope out of the on-screen page and reveals it only
   *  in the printed output — for a summary that would otherwise duplicate
   *  what the screen already shows. */
  onScreen?: "visible" | "hidden";
}) {
  if (!SAFE_ID.test(id)) throw new Error(`PrintScope id must be a plain CSS identifier: ${id}`);

  // Screen-hiding is done in @media screen, NOT with the `hidden` attribute.
  // Tailwind's preflight declares `[hidden] { display: none !important }`
  // inside @layer base, and for !important declarations the cascade reverses
  // layer order — a layered !important beats an unlayered one whatever its
  // specificity. So `hidden` here could not be undone for print and the sheet
  // printed blank. Two media queries avoid the fight entirely.
  return (
    <div id={id} className={className}>
      <style>{`
        ${onScreen === "hidden" ? `@media screen { #${id} { display: none; } }` : ""}
        @media print {
          body * { visibility: hidden !important; }
          #${id} { display: block; position: absolute; inset: 0; margin: 0; padding: 24px; }
          #${id}, #${id} * { visibility: visible !important; }
        }
      `}</style>
      {children}
    </div>
  );
}
