import { useEffect, useRef } from "react";

/** A precise pointer with a following halo, scoped to the landing page. */
export function CustomCursor() {
  const surface = useRef<HTMLDivElement>(null);
  const point = useRef<HTMLSpanElement>(null);
  const halo = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const overlay = surface.current;
    const dot = point.current;
    const ring = halo.current;
    const scope = overlay?.closest<HTMLElement>(".edu-welcome");
    if (!overlay || !dot || !ring || !scope) return;

    const mouse = window.matchMedia("(any-hover: hover) and (any-pointer: fine)");
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    let visible = false;
    let frame = 0;
    let targetX = 0,
      targetY = 0,
      x = 0,
      y = 0;

    const hide = () => {
      visible = false;
      cancelAnimationFrame(frame);
      frame = 0;
      overlay.dataset.visible = "false";
      overlay.dataset.pressed = "false";
      scope.classList.remove("has-custom-cursor");
    };

    const paint = () => {
      frame = 0;
      if (!visible) return;
      x = reduced.matches ? targetX : x + (targetX - x) * 0.26;
      y = reduced.matches ? targetY : y + (targetY - y) * 0.26;
      ring.style.transform = `translate3d(${x}px,${y}px,0)`;
      if (Math.abs(targetX - x) + Math.abs(targetY - y) > 0.15)
        frame = requestAnimationFrame(paint);
    };

    const move = (event: PointerEvent) => {
      const target = event.target instanceof Element ? event.target : null;
      // Keep native text, range, select, iframe and touch interactions intact.
      if (
        !mouse.matches ||
        event.pointerType !== "mouse" ||
        !target ||
        !scope.contains(target) ||
        target.closest(
          "input,textarea,select,[contenteditable]:not([contenteditable=false]),iframe,[data-native-cursor]",
        )
      ) {
        hide();
        return;
      }
      targetX = event.clientX;
      targetY = event.clientY;
      if (!visible) {
        x = targetX;
        y = targetY;
        ring.style.transform = `translate3d(${x}px,${y}px,0)`;
      }
      dot.style.transform = `translate3d(${targetX}px,${targetY}px,0)`;
      const action = target.closest("a[href],button,summary,[role=button],[data-cursor-action]");
      overlay.dataset.interactive = String(
        !!action && !action.matches(":disabled,[aria-disabled=true]"),
      );
      overlay.dataset.visible = "true";
      visible = true;
      scope.classList.add("has-custom-cursor");
      if (!frame) frame = requestAnimationFrame(paint);
    };

    const down = (event: PointerEvent) => {
      if (event.pointerType !== "mouse") {
        hide();
        return;
      }
      if (visible) overlay.dataset.pressed = "true";
    };
    const up = () => {
      overlay.dataset.pressed = "false";
    };
    const keyboard = (event: KeyboardEvent) => {
      if (event.key === "Tab" || event.key === "Escape") hide();
    };
    const visibility = () => {
      if (document.hidden) hide();
    };

    document.addEventListener("pointermove", move, { passive: true });
    document.addEventListener("pointerdown", down, { passive: true });
    document.addEventListener("pointerup", up, { passive: true });
    document.addEventListener("pointercancel", hide);
    document.addEventListener("keydown", keyboard);
    document.addEventListener("visibilitychange", visibility);
    scope.addEventListener("pointerleave", hide);
    window.addEventListener("blur", hide);
    mouse.addEventListener("change", hide);
    reduced.addEventListener("change", hide);
    return () => {
      hide();
      document.removeEventListener("pointermove", move);
      document.removeEventListener("pointerdown", down);
      document.removeEventListener("pointerup", up);
      document.removeEventListener("pointercancel", hide);
      document.removeEventListener("keydown", keyboard);
      document.removeEventListener("visibilitychange", visibility);
      scope.removeEventListener("pointerleave", hide);
      window.removeEventListener("blur", hide);
      mouse.removeEventListener("change", hide);
      reduced.removeEventListener("change", hide);
    };
  }, []);

  return (
    <div ref={surface} className="lab-custom-cursor" aria-hidden="true" data-visible="false">
      <span ref={halo} className="lab-cursor-halo">
        <span />
      </span>
      <span ref={point} className="lab-cursor-point">
        <span />
      </span>
    </div>
  );
}
