import { defineConfig } from "vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import viteReact from "@vitejs/plugin-react";
import tsconfigPaths from "vite-tsconfig-paths";
import tailwindcss from "@tailwindcss/vite";
import { nitro } from "nitro/vite";

export default defineConfig(({ mode }) => ({
  plugins: [
    tsconfigPaths(),
    tailwindcss(),
    tanstackStart(),
    // Wrangler consumes the original fetch-style bundle. All other builds use
    // Nitro, which detects Vercel in CI and uses a Node server locally.
    mode !== "cloudflare" && nitro(),
    viteReact(),
  ],
  resolve: {
    alias: [
      // Silero VAD (@ricky0123/vad-web, diagnostics/experiment only) imports the
      // full onnxruntime-web bundle, whose WASM backend is the WebGPU-capable
      // "jsep" build (a 28 MB .jsep.wasm). Point it at the package's own
      // WASM-only entry instead: the plain 14 MB build in public/vad/
      // (scripts/copy-vad-assets.mjs). Exact match: nothing else imports it.
      { find: /^onnxruntime-web$/, replacement: "onnxruntime-web/wasm" },
    ],
  },
  ssr: {
    noExternal: [],
  },
}));
