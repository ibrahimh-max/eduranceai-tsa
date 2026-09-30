// How Edu is drawn — the seam that lets Rive and the image fallback share the
// same semantic contract. EduCharacter only ever passes
// an `EduState`; a renderer decides what that looks like.
//
import type { ComponentType } from "react";
import type { EduState } from "@/modules/eduTutor";
import { EDU_CUTOUTS } from "./eduCutouts";
import { EduRive } from "./EduRive";
import { ImagePose } from "./ImagePose";

export interface EduRendererProps {
  state: EduState;
}

export interface EduRenderer {
  id: string;
  /** Rive owns its authored motion; image poses use the legacy CSS/Framer
   * treatment supplied by EduCharacter. */
  motion: "authored" | "external";
  /** How this renderer's output for `state` must be composited onto the
   *  scene: "multiply" for art with a flat light backdrop, "normal" for
   *  true transparency. */
  blendFor(state: EduState): "normal" | "multiply";
  Component: ComponentType<EduRendererProps>;
}

export const imageEduRenderer: EduRenderer = {
  id: "image",
  motion: "external",
  blendFor: (state) => (EDU_CUTOUTS[state] ? "normal" : "multiply"),
  Component: ImagePose,
};

export const riveEduRenderer: EduRenderer = {
  id: "rive",
  motion: "authored",
  blendFor: () => "normal",
  Component: EduRive,
};

export const DEFAULT_EDU_RENDERER: EduRenderer = riveEduRenderer;
