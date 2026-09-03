import type { ComponentProps } from "react";
import { Link } from "@tanstack/react-router";
import {
  InteractiveHoverButtonContent,
  interactiveHoverButtonClasses,
} from "@/components/ui/interactive-hover-button";
import { cn } from "@/lib/utils";

type HoverActionProps = Omit<ComponentProps<typeof Link>, "children"> & { text: string };

/** Use a real link for navigation; reuse the supplied button's hover treatment. */
export function HoverAction({ text, className, ...props }: HoverActionProps) {
  return (
    <Link className={interactiveHoverButtonClasses(cn("lab-hover-action", className))} {...props}>
      <InteractiveHoverButtonContent text={text} />
    </Link>
  );
}
