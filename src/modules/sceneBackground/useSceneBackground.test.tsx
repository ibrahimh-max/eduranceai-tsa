import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { renderToStaticMarkup } from "react-dom/server";

(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

const CHILD = "11111111-2222-4333-8444-555555555555";
const getSession = vi.hoisted(() => vi.fn());
vi.mock("@/integrations/supabase/client", () => ({ supabase: { auth: { getSession } } }));

type Mod = typeof import("./useSceneBackground");
type Scenes = typeof import("@/modules/learnerScene/scenes");

// The hook caches the child id and pins the day per tab; a fresh module per
// test is a fresh "tab".
async function fresh(): Promise<{
  hook: Mod;
  scenes: Scenes;
  select: typeof import("./selectBackground");
  pools: typeof import("./pools");
}> {
  vi.resetModules();
  return {
    hook: await import("./useSceneBackground"),
    scenes: await import("@/modules/learnerScene/scenes"),
    select: await import("./selectBackground"),
    pools: await import("./pools"),
  };
}

function signedIn(id: string | null) {
  getSession.mockResolvedValue({ data: { session: id ? { user: { id } } : null }, error: null });
}

beforeEach(() => signedIn(CHILD));
afterEach(() => {
  getSession.mockReset();
  vi.useRealTimers();
});

describe("withBackground", () => {
  it("marks the slot pending while the choice is unresolved, so no default is drawn", async () => {
    const { hook, scenes } = await fresh();
    const s = hook.withBackground(scenes.READING_ROOM, undefined);
    expect(s.layers.background).toMatchObject({ src: null, pending: true });
    expect(s.fallbackBackgrounds).toEqual(scenes.READING_ROOM.fallbackBackgrounds);
  });

  it("leaves the scene untouched when there is nothing to choose", async () => {
    const { hook, scenes } = await fresh();
    expect(hook.withBackground(scenes.MATH_LAB, null)).toBe(scenes.MATH_LAB);
  });

  it("puts the chosen image and its focal point in the background slot", async () => {
    const { hook, scenes } = await fresh();
    const s = hook.withBackground(scenes.WRITING_STUDIO, {
      src: "/scenes/writing/x.webp",
      position: "50% 50%",
    });
    expect(s.layers.background).toMatchObject({
      src: "/scenes/writing/x.webp",
      position: "50% 50%",
    });
    expect(s.layers.background.pending).toBeUndefined();
    // The existing default stays as the load-failure fallback.
    expect(s.fallbackBackgrounds).toEqual(scenes.WRITING_STUDIO.fallbackBackgrounds);
  });
});

describe("useSceneBackground", () => {
  function Probe({
    hook,
    screen,
    out,
  }: {
    hook: Mod;
    screen: "reading" | "writing" | "math";
    out: unknown[];
  }) {
    out.push(hook.useSceneBackground(screen));
    return null;
  }

  it("is pending first, then resolves to this child's deterministic pick", async () => {
    const { hook, select, pools } = await fresh();
    const seen: unknown[] = [];
    await act(async () => {
      create(<Probe hook={hook} screen="reading" out={seen} />);
    });
    expect(seen[0]).toBeUndefined();
    const expected = select.selectBackground(
      "reading",
      { childId: CHILD, day: select.dayKey() },
      pools.BACKGROUND_POOLS,
    );
    expect(seen.at(-1)).toEqual(expected);
  });

  it("never changes across re-renders (state changes within a lesson)", async () => {
    const { hook } = await fresh();
    const seen: unknown[] = [];
    let r!: ReactTestRenderer;
    await act(async () => {
      r = create(<Probe hook={hook} screen="math" out={seen} />);
    });
    const settled = seen.at(-1);
    for (let i = 0; i < 25; i++) {
      await act(async () => {
        r.update(<Probe hook={hook} screen="math" out={seen} />);
      });
    }
    expect(settled).toBeTruthy();
    for (const v of seen.slice(seen.indexOf(settled))) expect(v).toBe(settled);
  });

  it("renders the image on a remount's first frame instead of flashing pending", async () => {
    const { hook } = await fresh();
    const first: unknown[] = [];
    let r!: ReactTestRenderer;
    await act(async () => {
      r = create(<Probe hook={hook} screen="writing" out={first} />);
    });
    expect(first[0]).toBeUndefined(); // the very first mount in a tab does wait
    await act(async () => r.unmount());
    const second: unknown[] = [];
    await act(async () => {
      create(<Probe hook={hook} screen="writing" out={second} />);
    });
    expect(second[0]).toEqual(first.at(-1));
    expect(second[0]).toBeTruthy();
  });

  it("keeps the session's day pinned, so a lesson past midnight never re-rolls", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(2026, 8, 27, 23, 58));
    const { hook, select, pools } = await fresh();
    const before: unknown[] = [];
    await act(async () => {
      create(<Probe hook={hook} screen="reading" out={before} />);
    });
    vi.setSystemTime(new Date(2026, 8, 28, 0, 5));
    const after: unknown[] = [];
    await act(async () => {
      create(<Probe hook={hook} screen="reading" out={after} />);
    });
    expect(after.at(-1)).toEqual(before.at(-1));
    // Sanity: the pin matters — some other day would choose from the same
    // child's hash space independently.
    expect(
      select.selectBackground(
        "reading",
        { childId: CHILD, day: "2026-09-27" },
        pools.BACKGROUND_POOLS,
      ),
    ).toEqual(before.at(-1));
  });

  it("falls back to the default (null) when there is no session", async () => {
    signedIn(null);
    const { hook } = await fresh();
    const seen: unknown[] = [];
    await act(async () => {
      create(<Probe hook={hook} screen="reading" out={seen} />);
    });
    expect(seen.at(-1)).toBeNull();
  });

  it("falls back to the default (null) when the session can't be read", async () => {
    getSession.mockRejectedValue(new Error("storage unavailable"));
    const { hook } = await fresh();
    const seen: unknown[] = [];
    await act(async () => {
      create(<Probe hook={hook} screen="math" out={seen} />);
    });
    expect(seen.at(-1)).toBeNull();
  });
});

describe("SceneBackground with a chosen image", () => {
  it("draws nothing while pending — not the default image", async () => {
    const { hook, scenes } = await fresh();
    const { SceneBackground } = await import("@/modules/learnerScene/SceneBackground");
    const html = renderToStaticMarkup(
      <SceneBackground scene={hook.withBackground(scenes.READING_ROOM, undefined)} />,
    );
    expect(html).not.toContain("<img");
    expect(html).not.toContain("reading-bg");
  });

  it("draws the chosen image, faded in, in place of the default", async () => {
    const { hook, scenes } = await fresh();
    const { SceneBackground } = await import("@/modules/learnerScene/SceneBackground");
    const html = renderToStaticMarkup(
      <SceneBackground
        scene={hook.withBackground(scenes.MATH_LAB, {
          src: "/scenes/math/1790335647240.webp",
          position: "50% 50%",
        })}
      />,
    );
    expect(html).toContain('src="/scenes/math/1790335647240.webp"');
    expect(html).toContain("ls-layer--fade");
    // Position travels as a custom property so a portrait override can apply.
    expect(html).toContain("--ls-pos:50% 50%");
    expect(html).not.toContain("reading-bg");
  });

  it("falls back to the existing default when the chosen image fails to load", async () => {
    const { hook, scenes } = await fresh();
    const { SceneBackground } = await import("@/modules/learnerScene/SceneBackground");
    let r!: ReactTestRenderer;
    await act(async () => {
      r = create(
        <SceneBackground
          scene={hook.withBackground(scenes.READING_ROOM, { src: "/scenes/reading/missing.webp" })}
        />,
      );
    });
    const img = () => r.root.findAll((n) => n.type === "img")[0];
    expect(img().props.src).toBe("/scenes/reading/missing.webp");
    await act(async () => img().props.onError());
    expect(img().props.src).toBe("/reading-bg.webp");
    await act(async () => img().props.onError());
    expect(img().props.src).toBe("/reading-bg.png");
    // Every image failing leaves the CSS gradient — never a broken page.
    await act(async () => img().props.onError());
    expect(r.root.findAll((n) => n.type === "img")).toHaveLength(0);
  });
});
