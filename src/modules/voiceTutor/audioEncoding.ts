// Converts a recorded audio Blob to a base64 string for a server function's
// JSON input — createServerFn validators expect plain JSON-serializable
// data, not multipart bodies, so a multipart request only happens once,
// server-side, against whatever transcription vendor is configured.
// Moved from modules/reading/audioEncoding.ts — nothing here is
// reading-specific; it's used by useVoiceTutor.transcribe() for any domain.

export function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = reader.result;
      if (typeof result !== "string") {
        reject(new Error("Unexpected FileReader result"));
        return;
      }
      // result is "data:<mime>;base64,<data>" — strip the prefix.
      const comma = result.indexOf(",");
      resolve(comma === -1 ? result : result.slice(comma + 1));
    };
    reader.onerror = () => reject(reader.error ?? new Error("FileReader failed"));
    reader.readAsDataURL(blob);
  });
}
