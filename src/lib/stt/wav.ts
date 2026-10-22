// Small, dependency-free helpers for the 16-bit PCM WAV the client sends
// (voiceTutor/clipProcessing.encodeWav: 16 kHz, mono). Anything that is not
// such a WAV gives null rather than a guess.

export interface PcmWav {
  sampleRate: number;
  channels: number;
  /** Byte offset and length of the sample data. */
  dataOffset: number;
  dataLength: number;
}

/** Locate the fmt and data chunks of a 16-bit PCM WAV, or null. */
export function parsePcmWav(buf: Uint8Array): PcmWav | null {
  if (buf.length < 44) return null;
  const view = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  const tag = (o: number) => String.fromCharCode(buf[o], buf[o + 1], buf[o + 2], buf[o + 3]);
  if (tag(0) !== "RIFF" || tag(8) !== "WAVE") return null;
  let offset = 12;
  let fmt: { sampleRate: number; channels: number } | null = null;
  while (offset + 8 <= buf.length) {
    const id = tag(offset);
    const size = view.getUint32(offset + 4, true);
    const body = offset + 8;
    if (id === "fmt ") {
      if (size < 16 || body + 16 > buf.length) return null;
      const format = view.getUint16(body, true);
      const bits = view.getUint16(body + 14, true);
      if (format !== 1 || bits !== 16) return null;
      fmt = { channels: view.getUint16(body + 2, true), sampleRate: view.getUint32(body + 4, true) };
    } else if (id === "data") {
      if (!fmt) return null;
      return { ...fmt, dataOffset: body, dataLength: Math.min(size, buf.length - body) };
    }
    offset = body + size + (size % 2);
  }
  return null;
}

/** Loudest 20 ms frame RMS (0..1), the same measure the recorder reports. */
export function wavPeakRms(buf: Uint8Array): number | null {
  const wav = parsePcmWav(buf);
  if (!wav || wav.channels < 1) return null;
  const view = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  const frameSamples = Math.max(1, Math.round(wav.sampleRate * 0.02)) * wav.channels;
  const total = Math.floor(wav.dataLength / 2);
  let peak = 0;
  for (let start = 0; start + frameSamples <= total; start += frameSamples) {
    let sum = 0;
    for (let i = start; i < start + frameSamples; i++) {
      const s = view.getInt16(wav.dataOffset + i * 2, true) / 32768;
      sum += s * s;
    }
    peak = Math.max(peak, Math.sqrt(sum / frameSamples));
  }
  return Math.round(peak * 10000) / 10000;
}

/** The same WAV with `padMs` of silence added before and after the samples. */
export function padWav(buf: Uint8Array, padMs: number): Uint8Array | null {
  const wav = parsePcmWav(buf);
  if (!wav) return null;
  const padBytes = Math.round((wav.sampleRate * padMs) / 1000) * wav.channels * 2;
  const dataLength = wav.dataLength + padBytes * 2;
  const out = new Uint8Array(44 + dataLength);
  const view = new DataView(out.buffer);
  const str = (o: number, s: string) => {
    for (let i = 0; i < s.length; i++) out[o + i] = s.charCodeAt(i);
  };
  str(0, "RIFF");
  view.setUint32(4, 36 + dataLength, true);
  str(8, "WAVE");
  str(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, wav.channels, true);
  view.setUint32(24, wav.sampleRate, true);
  view.setUint32(28, wav.sampleRate * wav.channels * 2, true);
  view.setUint16(32, wav.channels * 2, true);
  view.setUint16(34, 16, true);
  str(36, "data");
  view.setUint32(40, dataLength, true);
  out.set(buf.subarray(wav.dataOffset, wav.dataOffset + wav.dataLength), 44 + padBytes);
  return out;
}
