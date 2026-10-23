// Capture diagnostics (diagnostics only, never used to decide anything):
// what microphone processing was asked for and what the browser actually
// applied, and what is inside the exact clip that was sent. Pure functions,
// so they can be tested without a browser. Nothing here stores audio.
//
// Why: the same speech gets better results in Deepgram's playground than
// through the app. The usual suspects are microphone processing (noise
// suppression / auto gain), the container and sample rate, and what our
// processing (trim, gain, 16 kHz WAV) did to the clip. These facts let a
// person compare the two on one attempt.

/** What the browser says it applied (MediaStreamTrack.getSettings()). null
 *  = the browser did not report it. */
export interface AppliedTrackSettings {
  echoCancellation: boolean | null;
  noiseSuppression: boolean | null;
  autoGainControl: boolean | null;
  sampleRate: number | null;
  channelCount: number | null;
}

const bool = (v: unknown): boolean | null => (typeof v === "boolean" ? v : null);
const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);

/** The five settings that matter, from track.getSettings(); never the device id or label. */
export function pickTrackSettings(settings: Partial<MediaTrackSettings> | null | undefined): AppliedTrackSettings {
  const s = (settings ?? {}) as Record<string, unknown>;
  return {
    echoCancellation: bool(s.echoCancellation),
    noiseSuppression: bool(s.noiseSuppression),
    autoGainControl: bool(s.autoGainControl),
    sampleRate: num(s.sampleRate),
    channelCount: num(s.channelCount),
  };
}

/** getSettings() on the first audio track, tolerating browsers without it. */
export function appliedTrackSettings(stream: { getAudioTracks(): { getSettings?: () => MediaTrackSettings }[] }): AppliedTrackSettings | null {
  const track = stream.getAudioTracks()[0];
  if (!track || typeof track.getSettings !== "function") return null;
  try {
    return pickTrackSettings(track.getSettings());
  } catch {
    return null;
  }
}

/** The audio constraints asked for, as plain JSON ("browser-default" for `true`). */
export function describeConstraints(c: MediaTrackConstraints | boolean | undefined): Record<string, unknown> | "browser-default" {
  if (c === true || c === undefined || c === false) return "browser-default";
  return JSON.parse(JSON.stringify(c)) as Record<string, unknown>;
}

const onOff = (v: boolean | null) => (v === null ? "?" : v ? "on" : "off");

/** One line: "ec=on ns=off agc=on 48000 Hz 1 ch". */
export function describeTrackSettings(s: AppliedTrackSettings | null): string {
  if (!s) return "not reported";
  return `ec=${onOff(s.echoCancellation)} ns=${onOff(s.noiseSuppression)} agc=${onOff(s.autoGainControl)} ${
    s.sampleRate ?? "?"
  } Hz ${s.channelCount ?? "?"} ch`;
}

/** D2: microphone processing combinations to try on /diagnostics/voice.
 *  "default" sends exactly what production sends today. */
export interface ConstraintPreset {
  id: string;
  label: string;
  /** null = whatever production uses (the active configuration). */
  constraints: MediaTrackConstraints | null;
}

export const CONSTRAINT_PRESETS: readonly ConstraintPreset[] = [
  { id: "default", label: "As production (default)", constraints: null },
  { id: "ns-off", label: "Noise suppression OFF", constraints: { noiseSuppression: false } },
  { id: "agc-off", label: "Auto gain OFF", constraints: { autoGainControl: false } },
  {
    id: "ns-agc-off",
    label: "Noise suppression OFF + auto gain OFF",
    constraints: { noiseSuppression: false, autoGainControl: false },
  },
  {
    id: "all-off",
    label: "Noise suppression, auto gain, echo cancellation all OFF",
    constraints: { noiseSuppression: false, autoGainControl: false, echoCancellation: false },
  },
  {
    id: "all-on",
    label: "Noise suppression, auto gain, echo cancellation all ON",
    constraints: { noiseSuppression: true, autoGainControl: true, echoCancellation: true },
  },
];

export function constraintPreset(id: string | null | undefined): ConstraintPreset {
  return CONSTRAINT_PRESETS.find((p) => p.id === id) ?? CONSTRAINT_PRESETS[0];
}

// ---------------------------------------------------------------------------
// D3: what is inside the clip

export interface AudioHeaderCheck {
  container: "wav" | "webm" | "ogg" | "mp4" | "unknown";
  sampleRate: number | null;
  channels: number | null;
  bitDepth: number | null;
  /** WAV: 1 = PCM. */
  formatCode: number | null;
  /** WAV: the data chunk's declared size, and the bytes actually present. */
  declaredDataBytes: number | null;
  actualDataBytes: number | null;
  dataLengthMatches: boolean | null;
  /** WAV: from the data length; others need decoding. */
  durationMs: number | null;
  notes: string[];
}

const empty = (container: AudioHeaderCheck["container"], notes: string[] = []): AudioHeaderCheck => ({
  container,
  sampleRate: null,
  channels: null,
  bitDepth: null,
  formatCode: null,
  declaredDataBytes: null,
  actualDataBytes: null,
  dataLengthMatches: null,
  durationMs: null,
  notes,
});

const ascii = (b: Uint8Array, o: number, n: number) => String.fromCharCode(...b.subarray(o, o + n));

function checkWav(b: Uint8Array): AudioHeaderCheck {
  const out = empty("wav");
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
  const declaredRiff = v.getUint32(4, true);
  if (declaredRiff + 8 !== b.length) out.notes.push(`RIFF size says ${declaredRiff + 8} bytes, file has ${b.length}`);
  let o = 12;
  while (o + 8 <= b.length) {
    const id = ascii(b, o, 4);
    const size = v.getUint32(o + 4, true);
    const body = o + 8;
    if (id === "fmt " && body + 16 <= b.length) {
      out.formatCode = v.getUint16(body, true);
      out.channels = v.getUint16(body + 2, true);
      out.sampleRate = v.getUint32(body + 4, true);
      out.bitDepth = v.getUint16(body + 14, true);
    } else if (id === "data") {
      out.declaredDataBytes = size;
      out.actualDataBytes = Math.max(0, b.length - body);
      out.dataLengthMatches = size === out.actualDataBytes;
      if (out.sampleRate && out.channels && out.bitDepth) {
        const frames = Math.min(size, out.actualDataBytes) / (out.channels * (out.bitDepth / 8));
        out.durationMs = Math.round((frames * 1000) / out.sampleRate);
      }
      break;
    }
    o = body + size + (size % 2);
  }
  if (out.formatCode === null) out.notes.push("no fmt chunk");
  if (out.declaredDataBytes === null) out.notes.push("no data chunk");
  return out;
}

/** EBML variable-length integer at `o`: [value, length]. */
function vint(b: Uint8Array, o: number, keepMarker = false): [number, number] {
  const first = b[o];
  let len = 1;
  while (len <= 8 && !(first & (0x80 >> (len - 1)))) len++;
  if (len > 8 || o + len > b.length) return [NaN, 1];
  let value = keepMarker ? first : first & (0xff >> len);
  let allOnes = (first & (0xff >> len)) === 0xff >> len;
  for (let i = 1; i < len; i++) {
    value = value * 256 + b[o + i];
    if (b[o + i] !== 0xff) allOnes = false;
  }
  return [allOnes && !keepMarker ? Infinity : value, len];
}

function checkWebm(b: Uint8Array): AudioHeaderCheck {
  const out = empty("webm");
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
  // Scan for the audio elements: SamplingFrequency (0xB5, float), Channels
  // (0x9F, uint), BitDepth (0x6264, uint), and the Segment size (0x18538067).
  for (let o = 0; o < b.length - 2; o++) {
    if (b[o] === 0x18 && b[o + 1] === 0x53 && b[o + 2] === 0x80 && b[o + 3] === 0x67) {
      const [size] = vint(b, o + 4);
      out.declaredDataBytes = Number.isFinite(size) ? size : null;
      if (size === Infinity) out.notes.push("segment size unknown (a live MediaRecorder stream; normal)");
    }
    if (b[o] === 0xb5 && out.sampleRate === null) {
      const [size, n] = vint(b, o + 1);
      const at = o + 1 + n;
      if (size === 8 && at + 8 <= b.length) out.sampleRate = v.getFloat64(at);
      else if (size === 4 && at + 4 <= b.length) out.sampleRate = v.getFloat32(at);
    }
    if (b[o] === 0x9f && out.channels === null) {
      const [size, n] = vint(b, o + 1);
      if (size === 1) out.channels = b[o + 1 + n];
    }
    if (b[o] === 0x62 && b[o + 1] === 0x64 && out.bitDepth === null) {
      const [size, n] = vint(b, o + 2);
      if (size === 1) out.bitDepth = b[o + 2 + n];
    }
  }
  if (out.sampleRate !== null && !Number.isFinite(out.sampleRate)) out.sampleRate = null;
  if (out.sampleRate === null) out.notes.push("sampling frequency not found");
  out.notes.push("Opus: decoded audio is 48 kHz whatever the header says");
  return out;
}

function checkOgg(b: Uint8Array): AudioHeaderCheck {
  const out = empty("ogg");
  for (let o = 0; o + 19 <= b.length; o++) {
    if (ascii(b, o, 8) === "OpusHead") {
      const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
      out.channels = b[o + 9];
      out.sampleRate = v.getUint32(o + 12, true);
      out.notes.push("OpusHead sample rate is the INPUT rate; Opus decodes at 48 kHz");
      return out;
    }
  }
  out.notes.push("no OpusHead found");
  return out;
}

/** What the clip's own header says. Never throws. */
export function inspectAudioHeader(bytes: Uint8Array): AudioHeaderCheck {
  try {
    if (bytes.length >= 12 && ascii(bytes, 0, 4) === "RIFF" && ascii(bytes, 8, 4) === "WAVE") return checkWav(bytes);
    if (bytes.length >= 4 && bytes[0] === 0x1a && bytes[1] === 0x45 && bytes[2] === 0xdf && bytes[3] === 0xa3) {
      return checkWebm(bytes);
    }
    if (bytes.length >= 4 && ascii(bytes, 0, 4) === "OggS") return checkOgg(bytes);
    if (bytes.length >= 8 && ascii(bytes, 4, 4) === "ftyp") return empty("mp4", ["MP4 header not parsed (the codec is in MediaRecorder.mimeType)"]);
    return empty("unknown", ["unrecognised header"]);
  } catch (error) {
    return empty("unknown", [`header check failed: ${error instanceof Error ? error.message : "error"}`]);
  }
}

/** Duration, peak sample, overall RMS and loudest 20 ms frame of mono PCM. */
export interface PcmStats {
  durationMs: number;
  peak: number;
  rms: number;
  peakFrameRms: number;
}

export function pcmStats(pcm: Float32Array, sampleRate: number): PcmStats {
  const r4 = (x: number) => Math.round(x * 10000) / 10000;
  let peak = 0;
  let sum = 0;
  for (let i = 0; i < pcm.length; i++) {
    const a = Math.abs(pcm[i]);
    if (a > peak) peak = a;
    sum += pcm[i] * pcm[i];
  }
  const frame = Math.max(1, Math.round(sampleRate * 0.02));
  let peakFrame = 0;
  for (let i = 0; i + frame <= pcm.length; i += frame) {
    let s = 0;
    for (let k = i; k < i + frame; k++) s += pcm[k] * pcm[k];
    peakFrame = Math.max(peakFrame, Math.sqrt(s / frame));
  }
  return {
    durationMs: Math.round((pcm.length * 1000) / sampleRate),
    peak: r4(peak),
    rms: pcm.length ? r4(Math.sqrt(sum / pcm.length)) : 0,
    peakFrameRms: r4(peakFrame),
  };
}

/** 16-bit PCM WAV samples as floats (first channel), or null for anything else. */
export function wavSamples(bytes: Uint8Array): { pcm: Float32Array; sampleRate: number } | null {
  const h = inspectAudioHeader(bytes);
  if (h.container !== "wav" || h.formatCode !== 1 || h.bitDepth !== 16 || !h.sampleRate || !h.channels) return null;
  if (h.actualDataBytes === null || h.declaredDataBytes === null) return null;
  const dataStart = bytes.length - h.actualDataBytes;
  const frames = Math.floor(Math.min(h.declaredDataBytes, h.actualDataBytes) / (2 * h.channels));
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const pcm = new Float32Array(frames);
  for (let i = 0; i < frames; i++) pcm[i] = v.getInt16(dataStart + i * 2 * h.channels, true) / 32768;
  return { pcm, sampleRate: h.sampleRate };
}

/** Did end-of-speech detection / the segmenter trim the clip, and by how much? */
export interface TrimSummary {
  trimmed: boolean | null;
  leadTrimmedMs: number | null;
  tailTrimmedMs: number | null;
  inputMs: number | null;
  outputMs: number | null;
  segmenter: string | null;
  gain: number | null;
  /** The processed WAV was sent (false: the original recording was). */
  processed: boolean | null;
}

export function trimSummary(
  p:
    | {
        applied: boolean;
        leadTrimmedMs: number | null;
        tailTrimmedMs: number | null;
        inputMs: number | null;
        outputMs: number | null;
        segmenter: string | null;
        gain: number | null;
      }
    | null
    | undefined,
): TrimSummary {
  if (!p) {
    return { trimmed: null, leadTrimmedMs: null, tailTrimmedMs: null, inputMs: null, outputMs: null, segmenter: null, gain: null, processed: null };
  }
  const lead = p.leadTrimmedMs ?? 0;
  const tail = p.tailTrimmedMs ?? 0;
  return {
    trimmed: p.applied ? lead + tail > 0 : false,
    leadTrimmedMs: p.leadTrimmedMs,
    tailTrimmedMs: p.tailTrimmedMs,
    inputMs: p.inputMs,
    outputMs: p.outputMs,
    segmenter: p.segmenter,
    gain: p.gain,
    processed: p.applied,
  };
}

// ---------------------------------------------------------------------------
// D3: one clip, analysed for the diagnostics page

export interface ClipAnalysis {
  bytes: number;
  mimeType: string;
  header: AudioHeaderCheck;
  /** From the WAV samples, or from decoding (webm/ogg/mp4), or null. */
  stats: PcmStats | null;
  statsSource: "wav" | "decoded" | null;
  trim: TrimSummary;
}

/** Header, level and trim facts for one clip. Never throws. `decode` turns
 *  a compressed clip into 16 kHz mono PCM (the browser's decoder). */
export async function analyseClip(
  blob: Blob,
  mimeType: string,
  processing: Parameters<typeof trimSummary>[0],
  decode?: (blob: Blob) => Promise<Float32Array>,
): Promise<ClipAnalysis> {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  const header = inspectAudioHeader(bytes);
  let stats: PcmStats | null = null;
  let statsSource: ClipAnalysis["statsSource"] = null;
  const wav = wavSamples(bytes);
  if (wav) {
    stats = pcmStats(wav.pcm, wav.sampleRate);
    statsSource = "wav";
  } else if (decode) {
    try {
      stats = pcmStats(await decode(blob), 16000);
      statsSource = "decoded";
    } catch {
      stats = null;
    }
  }
  return { bytes: bytes.length, mimeType, header, stats, statsSource, trim: trimSummary(processing) };
}

/** "wav 16000 Hz 1 ch 16-bit PCM data 12800/12800 bytes (ok) 400 ms". */
export function describeHeader(h: AudioHeaderCheck): string {
  const parts: string[] = [h.container];
  if (h.sampleRate !== null) parts.push(`${h.sampleRate} Hz`);
  if (h.channels !== null) parts.push(`${h.channels} ch`);
  if (h.bitDepth !== null) parts.push(`${h.bitDepth}-bit${h.formatCode === 1 ? " PCM" : h.formatCode !== null ? ` (format ${h.formatCode})` : ""}`);
  if (h.declaredDataBytes !== null && h.actualDataBytes !== null) {
    parts.push(`data ${h.declaredDataBytes}/${h.actualDataBytes} bytes (${h.dataLengthMatches ? "ok" : "MISMATCH"})`);
  } else if (h.declaredDataBytes !== null) {
    parts.push(`segment ${h.declaredDataBytes} bytes`);
  }
  if (h.durationMs !== null) parts.push(`${h.durationMs} ms`);
  return parts.join(" ") + (h.notes.length ? `; ${h.notes.join("; ")}` : "");
}

export function describeStats(s: PcmStats | null): string {
  return s ? `${s.durationMs} ms, peak ${s.peak}, RMS ${s.rms}, loudest 20 ms ${s.peakFrameRms}` : "not measured";
}

export function describeTrim(t: TrimSummary): string {
  if (t.processed === null) return "unknown";
  if (!t.processed) return "not processed: the original recording was sent";
  return `${t.trimmed ? "TRIMMED" : "not trimmed"}: ${t.inputMs ?? "?"} ms -> ${t.outputMs ?? "?"} ms (lead ${
    t.leadTrimmedMs ?? 0
  } ms, tail ${t.tailTrimmedMs ?? 0} ms), segmenter ${t.segmenter ?? "?"}, gain x${t.gain ?? 1}`;
}

/** A file name for a downloaded clip, by its type. */
export function clipFileName(mimeType: string, label: string): string {
  const m = mimeType.toLowerCase();
  const ext = m.includes("wav") ? "wav" : m.includes("ogg") ? "ogg" : m.includes("mp4") || m.includes("m4a") ? "m4a" : m.includes("webm") ? "webm" : "bin";
  return `${label.replace(/[^a-z0-9-]+/gi, "-")}.${ext}`;
}

/** Save a blob from the browser's memory as a file (no upload anywhere). */
export function downloadBlob(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// ---------------------------------------------------------------------------
// T6: device class from coarse hints only. Never the user-agent string, a
// device id, a model name or exact screen size: just one of four words.

export type DeviceClass = "mobile" | "tablet" | "desktop" | "unknown";

interface DeviceHints {
  navigator?: { userAgentData?: { mobile?: unknown }; maxTouchPoints?: unknown } | null;
  window?: {
    matchMedia?: (query: string) => { matches: boolean };
    screen?: { width?: number; height?: number };
    innerWidth?: number;
    innerHeight?: number;
  } | null;
}

/** Phone short sides are under 600 CSS px; tablets are at or above it. */
export const TABLET_MIN_SHORT_SIDE_PX = 600;

/**
 * mobile: the browser says so (userAgentData.mobile), or touch-first with a
 * short side under 600 px. tablet: touch-first and larger (iPadOS reports a
 * desktop browser, so the coarse pointer decides). desktop: a fine pointer
 * (touch laptops included). unknown: no browser hints at all.
 */
export function deviceClass(
  hints: DeviceHints = {
    navigator: typeof navigator !== "undefined" ? (navigator as DeviceHints["navigator"]) : null,
    window: typeof window !== "undefined" ? (window as unknown as DeviceHints["window"]) : null,
  },
): DeviceClass {
  const nav = hints.navigator;
  const win = hints.window;
  if (!nav || !win) return "unknown";
  if (nav.userAgentData?.mobile === true) return "mobile";
  let coarse: boolean | null = null;
  try {
    coarse = typeof win.matchMedia === "function" ? win.matchMedia("(pointer: coarse)").matches : null;
  } catch {
    coarse = null;
  }
  const touchPoints = typeof nav.maxTouchPoints === "number" ? nav.maxTouchPoints : 0;
  const touchFirst = coarse ?? touchPoints > 0;
  if (!touchFirst) return "desktop";
  const w = win.screen?.width ?? win.innerWidth;
  const h = win.screen?.height ?? win.innerHeight;
  if (typeof w !== "number" || typeof h !== "number" || !w || !h) return "unknown";
  return Math.min(w, h) < TABLET_MIN_SHORT_SIDE_PX ? "mobile" : "tablet";
}
