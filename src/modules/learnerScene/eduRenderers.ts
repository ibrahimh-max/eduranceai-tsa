// How Edu is drawn — the seam that lets Rive and the image fallback share the
// same semantic contract. EduCharacter only ever passes
// an `EduState`; a renderer decides what that looks like.
//
import type { ComponentType } from "react";
import type { EduState } from "@/modules/eduTutor";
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
  Component: ComponentType<EduRendererProps>;
}

export const imageEduRenderer: EduRenderer = {
  id: "image",
  motion: "external",
  Component: ImagePose,
};

export const riveEduRenderer: EduRenderer = {
  id: "rive",
  motion: "authored",
  Component: EduRive,
};

export const DEFAULT_EDU_RENDERER: EduRenderer = riveEduRenderer;
