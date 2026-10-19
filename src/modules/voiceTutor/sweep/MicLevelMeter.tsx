// Live microphone level on /diagnostics/voice: shows how loud the room and the
// speaker are, against the thresholds the capture uses. Nothing is recorded or
// saved; the stream is released when stopped or unmounted.

import { useCallback, useEffect, useRef, useState } from "react";
import { MIN_AUDIBLE_RMS, signalRms } from "../audioSignal";
import { HEARD_THRESHOLDS } from "../heardCheck";

/** RMS (0..1) as dBFS, floored at -90. */
export function toDbfs(rms: number): number {
  return rms <= 0 ? -90 : Math.max(-90, Math.round(20 * Math.log10(rms) * 10) / 10);
}

/** 0..100 bar width for a level, on a -70..0 dBFS scale. */
export function meterPercent(rms: number): number {
  return Math.max(0, Math.min(100, Math.round(((toDbfs(rms) + 70) / 70) * 100)));
}

export function MicLevelMeter() {
  const [level, setLevel] = useState<{ rms: number; peak: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const stopRef = useRef<(() => void) | null>(null);

  const stop = useCallback(() => {
    stopRef.current?.();
    stopRef.current = null;
    setLevel(null);
  }, []);

  const start = useCallback(async () => {
    setError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const context = new AudioContext();
      if (context.state === "suspended") await context.resume();
      const analyser = context.createAnalyser();
      analyser.fftSize = 1024;
      context.createMediaStreamSource(stream).connect(analyser);
      const samples = new Float32Array(analyser.fftSize);
      let peak = 0;
      let frame = 0;
      const tick = () => {
        analyser.getFloatTimeDomainData(samples);
        const rms = signalRms(samples);
        peak = Math.max(peak * 0.995, rms);
        setLevel({ rms, peak });
        frame = requestAnimationFrame(tick);
      };
      frame = requestAnimationFrame(tick);
      stopRef.current = () => {
        cancelAnimationFrame(frame);
        stream.getTracks().forEach((t) => t.stop());
        void context.close().catch(() => {});
      };
    } catch (e) {
      setError(e instanceof Error ? `${e.name}: ${e.message}` : String(e));
    }
  }, []);

  useEffect(() => () => stopRef.current?.(), []);

  return (
    <div data-section="mic-level" style={{ margin: "12px 0" }}>
      <button type="button" onClick={() => (level ? stop() : void start())}>
        {level ? "Stop mic level" : "Show live mic level"}
      </button>
      {error && <span> {error}</span>}
      {level && (
        <div style={{ marginTop: 8 }}>
          <div style={{ background: "#ddd", height: 14, width: "100%", maxWidth: 420 }}>
            <div
              data-field="mic-level-bar"
              style={{ background: "#2a9", height: 14, width: `${meterPercent(level.rms)}%` }}
            />
          </div>
          <div data-field="mic-level-text" style={{ fontSize: 13 }}>
            now {level.rms.toFixed(4)} RMS ({toDbfs(level.rms)} dBFS), recent peak{" "}
            {level.peak.toFixed(4)} | silence gate {MIN_AUDIBLE_RMS}, "quiet recording" below{" "}
            {HEARD_THRESHOLDS.weakPeakRms}
          </div>
        </div>
      )}
    </div>
  );
}
