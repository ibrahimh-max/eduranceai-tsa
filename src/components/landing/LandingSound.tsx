import { useEffect, useState } from "react";
import { Volume2, VolumeX } from "lucide-react";
import { landingAudio, subscribeAudio, type AudioStatus } from "@/lib/landing-audio";

export function LandingSound() {
  const [status, setStatus] = useState<AudioStatus>(() =>
    typeof window === "undefined"
      ? { enabled: true, welcomeState: "pending" }
      : landingAudio().status(),
  );
  useEffect(() => {
    const audio = landingAudio();
    setStatus(audio.status());
    const unsubscribe = subscribeAudio(setStatus);
    let lastPress: Element | null = null;
    let lastTime = 0;
    const pointer = (event: PointerEvent) => {
      // Touch/pen activation is granted on release; mouse activation is granted on press.
      if (event.type === "pointerdown" && event.pointerType !== "mouse") return;
      if (event.type === "pointerup" && event.pointerType === "mouse") return;
      if (event.button !== 0) return;
      const target = event.target instanceof Element ? event.target : null;
      if (!target || target.closest("[data-edu-audio-control]")) return;
      const instant = target.closest("[data-edu-sound=instant]");
      if (instant) {
        lastPress = instant;
        lastTime = event.timeStamp;
        audio.playAction();
      }
    };
    const click = (event: MouseEvent) => {
      const target = event.target instanceof Element ? event.target : null;
      if (!target || target.closest("[data-edu-audio-control]")) return;
      const control = target.closest("[data-edu-sound],.edu-library button,.edu-nav summary");
      if (
        control &&
        (event.detail === 0 || lastPress !== control || event.timeStamp - lastTime > 2000)
      )
        audio.playAction();
    };
    const visibility = () => {
      if (document.hidden) audio.stopAll();
    };
    document.addEventListener("pointerdown", pointer, true);
    document.addEventListener("pointerup", pointer, true);
    document.addEventListener("click", click, true);
    document.addEventListener("visibilitychange", visibility);
    return () => {
      unsubscribe();
      document.removeEventListener("pointerdown", pointer, true);
      document.removeEventListener("pointerup", pointer, true);
      document.removeEventListener("click", click, true);
      document.removeEventListener("visibilitychange", visibility);
    };
  }, []);
  const playing = status.welcomeState === "starting" || status.welcomeState === "playing";
  const toggleLabel = playing
    ? "Stop music and mute sounds"
    : status.enabled
      ? "Mute website sounds"
      : "Enable website sounds";
  return (
    <div className="edu-sound-controls" data-edu-audio-control>
      <button
        type="button"
        className="edu-sound-toggle"
        aria-label={toggleLabel}
        aria-pressed={status.enabled}
        title={toggleLabel}
        onClick={() => landingAudio().setEnabled(!status.enabled)}
      >
        {status.enabled ? <Volume2 size={17} /> : <VolumeX size={17} />}
      </button>
      {status.welcomeState === "failed" && (
        <span className="sr-only" role="status">
          Welcome music could not play.
        </span>
      )}
    </div>
  );
}
