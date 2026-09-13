import { defineConfig, type UserConfig } from "vite";
import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";
import { TanStackRouterVite } from "@tanstack/router-plugin/vite";

const vitestConfig = {
  test: {
    exclude: [
      "**/node_modules/**",
      "**/dist/**",
      "**/.git/**",
      "tests/landing-audio.test.mjs",
      "tests/adaptive-postgres-concurrency.test.mjs",
    ],
  },
  plugins: [TanStackRouterVite(), react()],
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
    tsconfigPaths: true,
  },
  build: {
    outDir: "dist",
    chunkSizeWarningLimit: 1000,
    rollupOptions: {
      output: {
        manualChunks(id) {
          // React vendor chunks
          if (id.includes("node_modules/react/") || id.includes("node_modules/react-dom/")) {
            return "react-vendor";
          }
          // TanStack vendor chunks
          if (id.includes("node_modules/@tanstack/")) {
            return "tanstack";
          }
          // Lucide icons (large library)
          if (id.includes("node_modules/lucide-react/")) {
            return "lucide";
          }
        },
      },
    },
  },
  server: {
    port: 3000,
  },
} satisfies UserConfig & { test: { exclude: string[] } };

export default defineConfig(vitestConfig);
