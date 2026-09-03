"use client";
import { useEffect, useRef, useState } from "react";
import {
  motion,
  useSpring,
  useTransform,
  useReducedMotion,
  type SpringOptions,
} from "framer-motion";
import { cn } from "@/lib/utils";
type Props = { className?: string; size?: number; springOptions?: SpringOptions };
export function Spotlight({ className, size = 450, springOptions = { bounce: 0 } }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const [hovered, setHovered] = useState(false);
  const reduced = useReducedMotion();
  const x = useSpring(0, springOptions),
    y = useSpring(0, springOptions);
  const left = useTransform(x, (value) => value - size / 2),
    top = useTransform(y, (value) => value - size / 2);
  useEffect(() => {
    const parent = ref.current?.parentElement;
    if (!parent || reduced) return;
    const move = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      const r = parent.getBoundingClientRect();
      x.set(e.clientX - r.left);
      y.set(e.clientY - r.top);
      setHovered(true);
    };
    const leave = () => setHovered(false);
    parent.addEventListener("pointermove", move);
    parent.addEventListener("pointerleave", leave);
    return () => {
      parent.removeEventListener("pointermove", move);
      parent.removeEventListener("pointerleave", leave);
    };
  }, [x, y, reduced]);
  return (
    <motion.div
      ref={ref}
      aria-hidden="true"
      className={cn("edu-spotlight", className)}
      style={{ width: size, height: size, left, top, opacity: hovered && !reduced ? 1 : 0 }}
    />
  );
}
