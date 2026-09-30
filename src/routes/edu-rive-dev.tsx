import { createFileRoute, notFound } from "@tanstack/react-router";
import { EduRiveDevHarness } from "@/modules/learnerScene/EduRiveDevHarness";

export const Route = createFileRoute("/edu-rive-dev")({
  beforeLoad: () => {
    if (!import.meta.env.DEV) throw notFound();
  },
  component: EduRiveDevHarness,
});
