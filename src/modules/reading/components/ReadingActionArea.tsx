// The state-driven control cluster beneath the word card. Previously all
// three controls (Listen, mic, Next) were visible simultaneously no matter
// what was happening; this shows only the one action relevant to the
// current moment, per `uiState`.
//
// `uiState` is DERIVED in routes/reading.tsx from state that already
// existed (voice.state/voice.recording from useVoiceTutor, plus the
// existing `banner`/`busy`/`attempts` reading-flow state) — see that
// file's `uiState` computation and its header comment for the mapping.
// This component owns no reading/voice logic of its own, only which
// buttons to show.

import { Check, Mic, Volume2 } from "lucide-react";
import type { ReactNode } from "react";
import { ManualFallback } from "./ManualFallback";

export type ReadingUiState =
  | "idle"
  | "ready-to-speak"
  | "listening"
  | "processing"
  | "correct"
  | "incorrect"
  | "technical-failure"
  | "remediation";

function Caption({ children }: { children: ReactNode }) {
  return (
    <span className="rounded-full bg-white/85 px-3 py-1 text-xs font-bold text-foreground shadow-sm">
      {children}
    </span>
  );
}

function ActionButton({
  onClick,
  disabled,
  label,
  caption,
  icon,
  tone,
  size = "primary",
  pulse = false,
}: {
  onClick: () => void;
  disabled?: boolean;
  label: string;
  caption: string;
  icon: ReactNode;
  tone: "mint" | "navy";
  size?: "primary" | "secondary";
  pulse?: boolean;
}) {
  const dimensions = size === "primary" ? "h-28 w-28 sm:h-32 sm:w-32" : "h-20 w-20 sm:h-24 sm:w-24";
  return (
    <div className="flex flex-col items-center gap-2">
      <button
        type="button"
        onClick={onClick}
        disabled={disabled}
        aria-label={label}
        className={`flex items-center justify-center rounded-full text-white shadow-xl transition-transform hover:scale-105 disabled:opacity-50 disabled:hover:scale-100 ${dimensions} ${
          pulse ? "animate-pulse-ring scale-105" : ""
        }`}
        style={{ background: tone === "mint" ? "var(--gradient-button)" : "var(--gradient-hero)" }}
      >
        {icon}
      </button>
      <Caption>{caption}</Caption>
    </div>
  );
}

function WaitingIndicator({ label }: { label: string }) {
  return (
    <div className="flex h-28 w-28 flex-col items-center justify-center gap-2 sm:h-32 sm:w-32">
      <div
        className="h-16 w-16 animate-pulse-ring rounded-full sm:h-20 sm:w-20"
        style={{ background: "var(--gradient-hero)" }}
      />
      <Caption>{label}</Caption>
    </div>
  );
}

export function ReadingActionArea({
  uiState,
  micSupported,
  onListen,
  onSpeak,
  onContinue,
  onManualContinue,
  showManualFallback,
}: {
  uiState: ReadingUiState;
  micSupported: boolean;
  onListen: () => void;
  onSpeak: () => void;
  onContinue: () => void;
  onManualContinue: () => void;
  showManualFallback: boolean;
}) {
  switch (uiState) {
    case "idle":
      return (
        <ActionButton
          onClick={onListen}
          label="Listen"
          caption="Listen"
          icon={<Volume2 className="h-11 w-11 sm:h-12 sm:w-12" />}
          tone="mint"
        />
      );

    case "ready-to-speak":
      if (!micSupported) {
        return (
          <ActionButton
            onClick={onManualContinue}
            label="Continue without speech check"
            caption="I said it!"
            icon={<Check className="h-11 w-11 sm:h-12 sm:w-12" />}
            tone="navy"
          />
        );
      }
      return (
        <ActionButton
          onClick={onSpeak}
          label="Your turn"
          caption="Your turn!"
          icon={<Mic className="h-11 w-11 sm:h-12 sm:w-12" />}
          tone="navy"
        />
      );

    case "listening":
      return <WaitingIndicator label="I'm listening…" />;

    case "processing":
      return <WaitingIndicator label="Checking…" />;

    case "correct":
    case "remediation":
      return (
        <ActionButton
          onClick={onContinue}
          label="Continue"
          caption="Continue"
          icon={<Check className="h-11 w-11 sm:h-12 sm:w-12" />}
          tone="mint"
        />
      );

    case "incorrect":
      return (
        <div className="flex flex-col items-center gap-3">
          <div className="flex items-center gap-5 sm:gap-8">
            <ActionButton
              onClick={onListen}
              label="Listen again"
              caption="Listen again"
              icon={<Volume2 className="h-8 w-8 sm:h-9 sm:w-9" />}
              tone="mint"
              size="secondary"
            />
            <ActionButton
              onClick={onSpeak}
              label="Try again"
              caption="Try again"
              icon={<Mic className="h-8 w-8 sm:h-9 sm:w-9" />}
              tone="navy"
              size="secondary"
            />
          </div>
        </div>
      );

    case "technical-failure":
      return (
        <div className="flex flex-col items-center gap-3">
          <ActionButton
            onClick={onSpeak}
            label="Try again"
            caption="Try again"
            icon={<Mic className="h-11 w-11 sm:h-12 sm:w-12" />}
            tone="navy"
          />
          {showManualFallback && <ManualFallback onClick={onManualContinue} />}
        </div>
      );
  }
}
