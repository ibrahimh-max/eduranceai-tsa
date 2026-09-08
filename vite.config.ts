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
  ssr: {
    noExternal: [],
  },
}));
