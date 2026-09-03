import { useEffect } from "react";
import { landingAudio } from "../../lib/landing-audio";

type AudioRouteStopper = Pick<ReturnType<typeof landingAudio>, "stopAll">;

type LandingAudioRouteLifecycleProps = {
  getAudio?: () => AudioRouteStopper;
};

/** Owns welcome-audio cleanup for the complete /welcome route lifetime. */
export function LandingAudioRouteLifecycle({
  getAudio = landingAudio,
}: LandingAudioRouteLifecycleProps) {
  useEffect(() => {
    const audio = getAudio();
    return () => audio.stopAll();
  }, [getAudio]);

  return null;
}
