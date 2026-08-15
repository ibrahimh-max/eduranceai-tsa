// Reading Practice — short-clip mic recorder. Feature-detected, SSR-safe,
// same "hide the affordance entirely rather than let it fail" philosophy
// as DoubtBox.tsx's voiceSupported gate: `supported` tells the caller
// whether to offer the "Your Turn" recording button at all, or fall back
// to the "I said it" tap-to-confirm control from the very start.
//
// One-tap recording (no press-and-hold, no second tap to stop) — a fixed
// short window is far more reliable for a young child than coordinating a
// two-step gesture.

import { useCallback, useRef, useState } from "react";

const MAX_RECORD_MS = 3500;

// Preference order: formats Sarvam documents accepting first, then
// whatever the browser actually supports — MediaRecorder's default output
// varies a lot by browser (Chrome: webm/opus, Firefox: ogg/opus, Safari:
// mp4/aac), so we ask for the best match rather than assume one.
const MIME_PREFERENCE = [
  "audio/wav",
  "audio/ogg;codecs=opus",
  "audio/mp4",
  "audio/webm;codecs=opus",
  "audio/webm",
];

function pickMimeType(): string | undefined {
  if (typeof MediaRecorder === "undefined" || !MediaRecorder.isTypeSupported) return undefined;
  return MIME_PREFERENCE.find((t) => MediaRecorder.isTypeSupported(t));
}

export interface RecordedClip {
  blob: Blob;
  mimeType: string;
}

export function useMicRecorder() {
  const [recording, setRecording] = useState(false);
  const supported =
    typeof window !== "undefined" &&
    !!navigator.mediaDevices?.getUserMedia &&
    typeof MediaRecorder !== "undefined";
  const streamRef = useRef<MediaStream | null>(null);

  const stopStream = useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
  }, []);

  /** Records for up to MAX_RECORD_MS and resolves with the clip, or null
   *  if recording isn't supported, permission was denied, or nothing
   *  usable was captured. Never rejects — callers should not need a
   *  try/catch around this. */
  const record = useCallback(async (): Promise<RecordedClip | null> => {
    if (!supported) return null;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      const mimeType = pickMimeType();
      const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
      const chunks: BlobPart[] = [];
      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunks.push(e.data);
      };

      setRecording(true);
      const result = await new Promise<RecordedClip | null>((resolve) => {
        recorder.onstop = () => {
          stopStream();
          if (chunks.length === 0) {
            resolve(null);
            return;
          }
          resolve({ blob: new Blob(chunks, { type: recorder.mimeType }), mimeType: recorder.mimeType });
        };
        recorder.onerror = () => {
          stopStream();
          resolve(null);
        };
        recorder.start();
        window.setTimeout(() => {
          if (recorder.state !== "inactive") recorder.stop();
        }, MAX_RECORD_MS);
      });
      setRecording(false);
      return result;
    } catch {
      // Permission denied, no mic hardware, etc.
      stopStream();
      setRecording(false);
      return null;
    }
  }, [supported, stopStream]);

  return { supported, recording, record };
}
