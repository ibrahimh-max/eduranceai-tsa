// How Edu is drawn — the seam that lets a Rive renderer replace the image
// renderer later without any caller changing. EduCharacter only ever passes
// an `EduState`; a renderer decides what that looks like.
//
// To add Rive: write a component that takes { state } and drives a Rive
// state machine input of the same name (talking, listening, celebrating…),
// wrap it in an EduRenderer with blendFor → "normal" (Rive output is truly
// transparent), and point DEFAULT_EDU_RENDERER at it.

import type { ComponentType } from "react";
import type { EduState } from "@/modules/eduTutor";
import { EDU_CUTOUTS } from "./eduCutouts";
import { ImagePose } from "./ImagePose";

export interface EduRendererProps {
  state: EduState;
}

export interface EduRenderer {
  id: string;
  /** How this renderer's output for `state` must be composited onto the
   *  scene: "multiply" for art with a flat light backdrop, "normal" for
   *  true transparency. */
  blendFor(state: EduState): "normal" | "multiply";
  Component: ComponentType<EduRendererProps>;
}

export const imageEduRenderer: EduRenderer = {
  id: "image",
  blendFor: (state) => (EDU_CUTOUTS[state] ? "normal" : "multiply"),
  Component: ImagePose,
};

export const DEFAULT_EDU_RENDERER: EduRenderer = imageEduRenderer;
