import { createFileRoute } from "@tanstack/react-router";
import { getVoiceHealth } from "@/lib/voiceHealth";

// GET /api/health/voice — booleans and a commit SHA only. See lib/voiceHealth.
export const Route = createFileRoute("/api/health/voice")({
  server: {
    handlers: {
      GET: async () => {
        const health = await getVoiceHealth();
        return Response.json(health, { headers: { "Cache-Control": "no-store" } });
      },
    },
  },
});
