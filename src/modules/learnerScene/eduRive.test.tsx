import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { useEffect } from "react";
import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { EduState } from "@/modules/eduTutor";
import { eduArtworkSrc } from "@/components/eduArtwork";

const mocks = vi.hoisted(() => ({
  reducedMotion: false,
  rive: null as any,
  riveCanvasMounts: 0,
  riveCanvasUnmounts: 0,
  useRive: vi.fn(),
}));

vi.mock("@rive-app/react-canvas", async () => {
  const actual =
    await vi.importActual<typeof import("@rive-app/react-canvas")>("@rive-app/react-canvas");
  const React = await vi.importActual<typeof import("react")>("react");
  function MockRiveCanvas(props: any) {
    React.useEffect(() => {
      mocks.riveCanvasMounts += 1;
      return () => {
        mocks.riveCanvasUnmounts += 1;
      };
    }, []);
    return React.createElement("canvas", props);
  }
  mocks.useRive.mockImplementation(() => ({
    rive: mocks.rive,
    RiveComponent: MockRiveCanvas,
  }));
  return { ...actual, useRive: mocks.useRive };
});

vi.mock("framer-motion", async () => {
  const actual = await vi.importActual<typeof import("framer-motion")>("framer-motion");
  return { ...actual, useReducedMotion: () => mocks.reducedMotion };
});

import { StateMachineInputType } from "@rive-app/react-canvas";
import { EduCharacter } from "./EduCharacter";
import { EduRive } from "./EduRive";
import { EduRiveClient } from "./EduRiveClient";
import {
  EDU_BEHAVIOR_STATES,
  EDU_RIVE_ASSET,
  EDU_RIVE_ARTBOARD,
  EDU_RIVE_STATE_MACHINE,
  resolveEduRiveStateInput,
  riveValueForEduState,
} from "./eduRiveContract";
import { imageEduRenderer } from "./eduRenderers";

let root: ReactTestRenderer | undefined;

function validRive(input: { name: string; type: StateMachineInputType; value: number | boolean }) {
  return {
    activeArtboard: EDU_RIVE_ARTBOARD,
    stateMachineNames: [EDU_RIVE_STATE_MACHINE],
    stateMachineInputs: () => [input],
    // The adapter starts the machine itself rather than autoplaying, so the
    // double has to offer the same entry point the runtime does.
    play: vi.fn(),
  };
}

beforeEach(() => {
  mocks.reducedMotion = false;
  mocks.rive = null;
  mocks.riveCanvasMounts = 0;
  mocks.riveCanvasUnmounts = 0;
  mocks.useRive.mockClear();
  (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
});

afterEach(async () => {
  if (root) await act(async () => root?.unmount());
  root = undefined;
});

describe("Edu Rive semantic contract", () => {
  it("maps every supported semantic state exhaustively and keeps invalid values private", () => {
    expect(EDU_BEHAVIOR_STATES).toEqual([
      "idle",
      "talking",
      "pointing",
      "listening",
      "thinking",
      "encouraging",
      "helping",
      "celebrating",
    ]);
    expect(EDU_BEHAVIOR_STATES.map(riveValueForEduState)).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
    expect(riveValueForEduState("unknown-internal-state")).toBeNull();
    expect(existsSync(resolve(`public${EDU_RIVE_ASSET}`))).toBe(true);
  });

  it("rejects an invalid runtime contract before replacing the fallback", () => {
    expect(() =>
      resolveEduRiveStateInput({
        activeArtboard: "Wrong",
        stateMachineNames: [EDU_RIVE_STATE_MACHINE],
        stateMachineInputs: () => [],
      }),
    ).toThrow(/artboard mismatch/);
    expect(() =>
      resolveEduRiveStateInput(
        validRive({ name: "State", type: StateMachineInputType.Boolean, value: false }),
      ),
    ).toThrow(/must be numeric/);
  });
});

describe("EduRive renderer", () => {
  it("keeps the static pose visible while Rive is unavailable", async () => {
    await act(async () => {
      root = create(<EduRiveClient state="talking" />);
    });
    expect(root!.root.findAllByType("img")).toHaveLength(1);
    expect(root!.root.findByProps({ "data-rive-status": "loading" })).toBeTruthy();
  });

  it("falls back to the static pose when the authored machine contract is invalid", async () => {
    mocks.rive = {
      activeArtboard: "Wrong",
      stateMachineNames: [EDU_RIVE_STATE_MACHINE],
      stateMachineInputs: () => [],
    };
    await act(async () => {
      root = create(<EduRiveClient state="helping" />);
    });
    expect(root!.root.findByProps({ "data-rive-status": "failed" })).toBeTruthy();
    expect(root!.root.findByType("img")).toBeTruthy();
    expect(root!.root.findAllByType("canvas")).toHaveLength(0);
  });

  it("accepts all eight states without remounting Rive or surrounding lesson logic", async () => {
    const input = { name: "State", type: StateMachineInputType.Number, value: 2 };
    mocks.rive = validRive(input);
    let lessonLogicMounts = 0;
    function LessonLogic() {
      useEffect(() => {
        lessonLogicMounts += 1;
      }, []);
      return null;
    }
    function Fixture({ state }: { state: EduState }) {
      return (
        <>
          <LessonLogic />
          <EduRiveClient state={state} />
        </>
      );
    }

    await act(async () => {
      root = create(<Fixture state="idle" />);
    });
    for (const state of EDU_BEHAVIOR_STATES) {
      await act(async () => root?.update(<Fixture state={state} />));
      expect(input.value).toBe(riveValueForEduState(state));
    }
    expect(lessonLogicMounts).toBe(1);
    expect(mocks.riveCanvasMounts).toBe(1);
    expect(mocks.riveCanvasUnmounts).toBe(0);
  });

  it("moves straight into talking from the states the old artboard could not leave", async () => {
    const input = { name: "State", type: StateMachineInputType.Number, value: 2 };
    mocks.rive = validRive(input);
    // The shipped artboard routes AnyState -> talking, so no state needs
    // routing through idle first.
    for (const stuck of ["listening", "thinking"] as const) {
      await act(async () => {
        root = create(<EduRiveClient state={stuck} />);
      });
      await act(async () => root?.update(<EduRiveClient state="talking" />));
      expect(input.value).toBe(riveValueForEduState("talking"));
      await act(async () => root?.unmount());
      root = undefined;
    }
  });

  it("starts the machine only once the first semantic state is in", async () => {
    const input = { name: "State", type: StateMachineInputType.Number, value: 2 };
    const rive = validRive(input);
    mocks.rive = rive;
    await act(async () => {
      root = create(<EduRiveClient state="celebrating" />);
    });
    expect(rive.play).toHaveBeenCalledWith(EDU_RIVE_STATE_MACHINE);
    // The authored input defaults to 2 (`pointing`); nothing may advance while
    // it still holds that.
    expect(input.value).toBe(riveValueForEduState("celebrating"));
  });

  it("uses a calm static pose and never starts Rive for reduced motion", async () => {
    mocks.reducedMotion = true;
    await act(async () => {
      root = create(<EduRive state="celebrating" />);
    });
    expect(mocks.useRive).not.toHaveBeenCalled();
    const image = root!.root.findByType("img");
    expect(image.props.src).toBe(eduArtworkSrc("idle"));
  });

  it("retains the explicit image renderer as an injectable fallback", async () => {
    await act(async () => {
      root = create(<EduCharacter eduState="idle" renderer={imageEduRenderer} />);
    });
    expect(root!.root.findByProps({ "data-edu-renderer": "image" })).toBeTruthy();
    expect(root!.root.findByType("img")).toBeTruthy();
  });
});
