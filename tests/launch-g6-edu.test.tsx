// G6 (launch fixes): Edu is a Rive animation on a <canvas>
// (learnerScene/EduRiveClient). Whenever it cannot play (a load error, the
// machine refusing to start, the GPU context being lost, loading that never
// finishes, or a browser without WebAssembly / a 2D canvas) the still pose is
// shown instead, and the canvas is removed. The Rive mocks follow
// src/modules/learnerScene/eduRive.test.tsx.
import type React from "react";
import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  rive: null as any,
  canvas: null as any,
  params: null as any,
  useRive: vi.fn(),
}));

vi.mock("@rive-app/react-canvas", async () => {
  const actual = await vi.importActual<typeof import("@rive-app/react-canvas")>("@rive-app/react-canvas");
  const React = await vi.importActual<typeof import("react")>("react");
  (mocks as any).MockRiveCanvas = (props: any) => React.createElement("canvas", props);
  return { ...actual, useRive: mocks.useRive };
});
vi.mock("@tanstack/react-router", () => ({ ClientOnly: ({ children }: any) => children }));
vi.mock("framer-motion", async () => {
  const actual = await vi.importActual<typeof import("framer-motion")>("framer-motion");
  return { ...actual, useReducedMotion: () => false };
});

import { StateMachineInputType } from "@rive-app/react-canvas";
import { EduRiveClient } from "../src/modules/learnerScene/EduRiveClient";
import { EduRive } from "../src/modules/learnerScene/EduRive";
import { riveSupported } from "../src/modules/learnerScene/eduCanvasCheck";
import { EDU_RIVE_ARTBOARD, EDU_RIVE_STATE_MACHINE } from "../src/modules/learnerScene/eduRiveContract";

let root: ReactTestRenderer | undefined;
const listeners: Record<string, (e: Event) => void> = {};

function validRive(play = vi.fn()) {
  return {
    activeArtboard: EDU_RIVE_ARTBOARD,
    stateMachineNames: [EDU_RIVE_STATE_MACHINE],
    stateMachineInputs: () => [{ name: "State", type: StateMachineInputType.Number, value: 2 }],
    play,
  };
}

beforeEach(() => {
  vi.useFakeTimers();
  mocks.rive = null;
  mocks.params = null;
  mocks.canvas = {
    addEventListener: (type: string, fn: (e: Event) => void) => (listeners[type] = fn),
    removeEventListener: () => {},
  };
  mocks.useRive.mockReset();
  mocks.useRive.mockImplementation((params: unknown) => {
    mocks.params = params;
    return { rive: mocks.rive, canvas: mocks.canvas, RiveComponent: (mocks as any).MockRiveCanvas };
  });
  (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(async () => {
  if (root) await act(async () => root?.unmount());
  root = undefined;
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const mount = async (el: React.ReactElement) => {
  await act(async () => {
    root = create(el);
  });
};
const view = () => ({
  still: root!.root.findAllByType("img").length > 0,
  canvases: root!.root.findAllByType("canvas").length,
  status: root!.root.findAll((n) => n.props["data-rive-status"] !== undefined)[0]?.props["data-rive-status"],
});

describe("G6 Edu: the still pose whenever the animation cannot play", () => {
  it("playing: the animation replaces the still pose", async () => {
    mocks.rive = validRive();
    await mount(<EduRiveClient state="idle" />);
    expect(view()).toEqual({ still: false, canvases: 1, status: "ready" });
  });

  it("while loading: the still pose, with the canvas invisible underneath", async () => {
    await mount(<EduRiveClient state="idle" />);
    expect(view()).toMatchObject({ still: true, status: "loading" });
    expect(root!.root.findByType("canvas").props.style.opacity).toBe(0);
  });

  it("a load error: the still pose and no canvas", async () => {
    await mount(<EduRiveClient state="idle" />);
    await act(async () => mocks.params.onLoadError({ data: "404" }));
    expect(view()).toEqual({ still: true, canvases: 0, status: "failed" });
  });

  it("the machine refuses to start (play throws): the still pose and no canvas", async () => {
    mocks.rive = validRive(
      vi.fn(() => {
        throw new Error("play() rejected");
      }),
    );
    await mount(<EduRiveClient state="idle" />);
    expect(view()).toEqual({ still: true, canvases: 0, status: "failed" });
  });

  it("the GPU drops the canvas context: the still pose and no canvas", async () => {
    mocks.rive = validRive();
    await mount(<EduRiveClient state="idle" />);
    await act(async () => listeners.webglcontextlost({ preventDefault() {} } as Event));
    expect(view()).toEqual({ still: true, canvases: 0, status: "failed" });
  });

  it("loading that never finishes: the still pose after the time limit", async () => {
    await mount(<EduRiveClient state="idle" />);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(20_000);
    });
    expect(view()).toEqual({ still: true, canvases: 0, status: "failed" });
  });

  it("an unsupported browser (no WebAssembly): the still pose, Rive never starts", async () => {
    vi.stubGlobal("window", {});
    vi.stubGlobal("document", { createElement: () => ({ getContext: () => ({}) }) });
    vi.stubGlobal("WebAssembly", undefined);
    expect(riveSupported()).toBe(false);
    await mount(<EduRive state="idle" />);
    expect(mocks.useRive).not.toHaveBeenCalled();
    expect(root!.root.findAllByType("img")).toHaveLength(1);
    expect(root!.root.findAllByType("canvas")).toHaveLength(0);
  });

  it("no 2D canvas either: unsupported", () => {
    vi.stubGlobal("window", {});
    vi.stubGlobal("document", { createElement: () => ({ getContext: () => null }) });
    expect(riveSupported()).toBe(false);
  });
});
