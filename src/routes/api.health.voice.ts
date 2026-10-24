import { createFileRoute } from "@tanstack/react-router";
import { getSttHealth, getVoiceHealth } from "@/lib/voiceHealth";

// GET /api/health/voice — booleans, provider/model names and a commit SHA
// only, never a key. See lib/voiceHealth.
export const Route = createFileRoute("/api/health/voice")({
  server: {
    handlers: {
      GET: async () => {
        const health = { ...(await getVoiceHealth()), ...getSttHealth() };
        return Response.json(health, { headers: { "Cache-Control": "no-store" } });
      },
    },
  },
});
