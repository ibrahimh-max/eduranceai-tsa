// Starts the dev server with every speech/voice provider key blanked out, so a
// local browser check (scripts/launch-checks/*) can never reach Groq, Deepgram
// or ElevenLabs, whatever is in .env. Existing environment variables win over
// .env, so an empty value here disables the provider.
//
//   node scripts/dev-no-provider-keys.mjs [--port 5174]
import { spawn } from "node:child_process";

const env = {
  ...process.env,
  GROQ_API_KEY: "",
  DEEPGRAM_API_KEY: "",
  ELEVENLABS_API_KEY: "",
  SARVAM_API_KEY: "",
  LOVABLE_API_KEY: "",
};
const args = ["vite", "dev", ...process.argv.slice(2)];
const child = spawn(process.platform === "win32" ? "npx.cmd" : "npx", args, {
  env,
  stdio: "inherit",
  shell: process.platform === "win32",
});
child.on("exit", (code) => process.exit(code ?? 0));
