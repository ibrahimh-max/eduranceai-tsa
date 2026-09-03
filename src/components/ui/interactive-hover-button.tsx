import * as React from "react";
import { ArrowRight } from "lucide-react";
import { cn } from "@/lib/utils";

export interface InteractiveHoverButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  text?: string;
}

/** Shared presentation keeps navigation links semantic without nesting a button. */
// eslint-disable-next-line react-refresh/only-export-components
export function interactiveHoverButtonClasses(className?: string) {
  return cn(
    "group/interactive relative inline-block w-32 cursor-pointer overflow-hidden rounded-full border bg-background p-2 text-center font-semibold text-foreground no-underline transition-colors disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50 motion-reduce:transition-none",
    className,
  );
}

export function InteractiveHoverButtonContent({ text }: { text: string }) {
  return (
    <>
      <span className="relative z-[1] inline-block translate-x-1 whitespace-nowrap transition-all duration-300 group-hover/interactive:translate-x-12 group-hover/interactive:opacity-0 group-focus-visible/interactive:translate-x-12 group-focus-visible/interactive:opacity-0 motion-reduce:transition-none">
        {text}
      </span>
      <span
        aria-hidden="true"
        className="pointer-events-none absolute left-0 top-0 z-10 flex h-full w-full translate-x-12 items-center justify-center gap-2 whitespace-nowrap text-primary-foreground opacity-0 transition-all duration-300 group-hover/interactive:-translate-x-1 group-hover/interactive:opacity-100 group-focus-visible/interactive:-translate-x-1 group-focus-visible/interactive:opacity-100 motion-reduce:transition-none"
      >
        <span>{text}</span>
        <ArrowRight size={17} aria-hidden="true" className="shrink-0" />
      </span>
      <span
        aria-hidden="true"
        className="pointer-events-none absolute left-[var(--hover-dot-left,20%)] top-[40%] z-0 h-2 w-2 scale-100 rounded-lg bg-primary transition-all duration-300 group-hover/interactive:left-0 group-hover/interactive:top-0 group-hover/interactive:h-full group-hover/interactive:w-full group-hover/interactive:scale-[1.8] group-focus-visible/interactive:left-0 group-focus-visible/interactive:top-0 group-focus-visible/interactive:h-full group-focus-visible/interactive:w-full group-focus-visible/interactive:scale-[1.8] motion-reduce:transition-none"
      />
    </>
  );
}

const InteractiveHoverButton = React.forwardRef<HTMLButtonElement, InteractiveHoverButtonProps>(
  ({ text = "Button", className, type = "button", ...props }, ref) => (
    <button ref={ref} type={type} className={interactiveHoverButtonClasses(className)} {...props}>
      <InteractiveHoverButtonContent text={text} />
    </button>
  ),
);

InteractiveHoverButton.displayName = "InteractiveHoverButton";
export { InteractiveHoverButton };
