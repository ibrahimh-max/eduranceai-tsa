import { defineConfig } from "vite";

export default defineConfig({
  plugins: [], // Add plugins here later if needed

  // TanStack Start specific options
  ssr: {
    noExternal: [], // Add packages here if needed
  },
});