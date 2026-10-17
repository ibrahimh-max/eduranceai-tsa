import { createFileRoute, notFound } from "@tanstack/react-router";
import { VoiceSelfTest } from "@/modules/voiceTutor/VoiceSelfTest";

// Flag-gated: on in dev, and in a deployment only when
// VITE_ENABLE_VOICE_DIAGNOSTICS=true is set at build time. Otherwise the route
// does not exist (404), so it is not discoverable by learners.
export const Route = createFileRoute("/diagnostics/voice")({
  beforeLoad: () => {
    if (!import.meta.env.DEV && import.meta.env.VITE_ENABLE_VOICE_DIAGNOSTICS !== "true") {
      throw notFound();
    }
  },
  component: VoiceSelfTest,
});
