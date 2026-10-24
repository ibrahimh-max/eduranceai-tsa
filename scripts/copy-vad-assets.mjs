// Copies the Silero VAD model and the ONNX Runtime WASM files it needs from
// node_modules into public/vad/, so they are served as static assets
// (/vad/...) in dev and included in every build. Runs automatically before
// `npm run dev` and every build script (npm "pre" hooks). public/vad/ is
// git-ignored: the files come from the pinned packages, not from the repo.
//
// Only the Silero capture experiment (/diagnostics/voice, or a non-default
// STT configuration) ever downloads them.

import { copyFileSync, existsSync, mkdirSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const out = join(root, "public", "vad");

export const VAD_ASSETS = [
  ["node_modules/@ricky0123/vad-web/dist/silero_vad_legacy.onnx", "silero_vad_legacy.onnx"],
  ["node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.wasm", "ort-wasm-simd-threaded.wasm"],
  ["node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.mjs", "ort-wasm-simd-threaded.mjs"],
];

mkdirSync(out, { recursive: true });
let copied = 0;
for (const [from, to] of VAD_ASSETS) {
  const src = join(root, from);
  if (!existsSync(src)) {
    // Never fail the build over an experiment: the app falls back to the
    // loudness-based capture when the VAD cannot load.
    console.warn(`[copy-vad-assets] missing ${from}; Silero capture will fall back to loudness`);
    continue;
  }
  const dst = join(out, to);
  if (!existsSync(dst) || statSync(dst).size !== statSync(src).size) {
    copyFileSync(src, dst);
    copied++;
  }
}
console.log(`[copy-vad-assets] ${copied} copied, ${VAD_ASSETS.length - copied} up to date -> public/vad/`);
