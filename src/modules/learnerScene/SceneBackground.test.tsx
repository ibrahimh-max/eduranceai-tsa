import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { hdSources } from "@/modules/sceneBackground/pools";
import { SceneBackground } from "./SceneBackground";
import type { SceneDefinition, SceneLayerSlot } from "./types";

let root: ReactTestRenderer | undefined;

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
});
afterEach(async () => {
  if (root) await act(async () => root?.unmount());
  root = undefined;
});

function scene(background: SceneLayerSlot): SceneDefinition {
  return {
    id: "test",
    layers: { background, midground: { src: null }, foreground: { src: null } },
    fallbackBackgrounds: [{ src: "/reading-bg.webp" }],
  };
}

async function render(background: SceneLayerSlot) {
  await act(async () => {
    root = create(<SceneBackground scene={scene(background)} />);
  });
  return root!.root;
}

describe("SceneBackground responsive selection", () => {
  it("renders a plain image when an entry has no renditions", async () => {
    const tree = await render({ src: "/scenes/reading/a.webp", position: "40% 50%" });
    expect(tree.findAllByType("picture")).toHaveLength(0);
    const img = tree.findByType("img");
    expect(img.props.src).toBe("/scenes/reading/a.webp");
    expect(img.props.style).toEqual({ "--ls-pos": "40% 50%" });
  });

  it("offers portrait art first, AVIF before WebP, with the original as fallback", async () => {
    const tree = await render({
      src: "/scenes/reading/a.webp",
      position: "50% 50%",
      portraitPosition: "30% 50%",
      sources: hdSources("reading", "a"),
    });
    const sources = tree.findAllByType("source");
    expect(sources.map((s) => [s.props.media ?? "any", s.props.type])).toEqual([
      ["(orientation: portrait)", "image/avif"],
      ["(orientation: portrait)", "image/webp"],
      ["any", "image/avif"],
      ["any", "image/webp"],
    ]);
    expect(sources[2].props.srcSet).toBe(
      "/scenes/reading/a-2560.avif 2560w, /scenes/reading/a-1600.avif 1600w",
    );
    expect(sources[0].props.srcSet).toBe("/scenes/reading/a-portrait-1080.avif 1080w");
    expect(sources[2].props.sizes).toBe("(min-aspect-ratio: 16/9) 100vw, 177.78vh");
    expect(sources[0].props.sizes).toBe("(min-aspect-ratio: 9/16) 100vw, 56.25vh");

    const img = tree.findByType("img");
    expect(img.props.src).toBe("/scenes/reading/a.webp");
    // Dedicated phone art is composed for portrait already: no crop override.
    expect(img.props.style).toEqual({ "--ls-pos": "50% 50%" });
  });

  it("applies a portrait crop position only while landscape art is what portrait shows", async () => {
    const tree = await render({
      src: "/scenes/reading/a.webp",
      position: "50% 50%",
      portraitPosition: "30% 50%",
    });
    expect(tree.findByType("img").props.style).toEqual({
      "--ls-pos": "50% 50%",
      "--ls-pos-portrait": "30% 50%",
    });
  });

  it("keeps a single eager, high-priority image request for the chosen background", async () => {
    const tree = await render({
      src: "/scenes/reading/a.webp",
      sources: hdSources("reading", "a"),
    });
    const imgs = tree.findAllByType("img");
    expect(imgs).toHaveLength(1);
    expect(imgs[0].props.loading).toBe("eager");
    expect(imgs[0].props.fetchPriority).toBe("high");
  });
});
