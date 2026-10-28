// Edu's Rive file and runtime are preloaded from the root head and warmed once
// on mount (src/lib/eduRivePreload.ts). Edu's own rendering is untouched.
import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  EDU_RIVE_FILE_URL,
  EDU_RIVE_WASM_URL,
  eduRivePreloadLinks,
  resetEduRiveWarmupForTests,
  warmEduRive,
} from "../src/lib/eduRivePreload";
import { EDU_RIVE_ASSET } from "../src/modules/learnerScene/eduRiveContract";

beforeEach(() => resetEduRiveWarmupForTests());
afterEach(() => {
  delete (globalThis as any).window;
});

describe("Edu Rive preload", () => {
  it("preloads exactly the file and runtime Edu loads, in fetch mode", () => {
    expect(EDU_RIVE_FILE_URL).toBe(EDU_RIVE_ASSET);
    expect(EDU_RIVE_WASM_URL).toMatch(/rive.*\.wasm/);
    const client = readFileSync("src/modules/learnerScene/EduRiveClient.tsx", "utf8");
    expect(client).toContain('import riveWasmUrl from "@rive-app/canvas/rive.wasm?url";');
    expect(eduRivePreloadLinks()).toEqual([
      { rel: "preload", as: "fetch", href: EDU_RIVE_FILE_URL, crossOrigin: "anonymous", fetchPriority: "low" },
      { rel: "preload", as: "fetch", href: EDU_RIVE_WASM_URL, type: "application/wasm", crossOrigin: "anonymous", fetchPriority: "low" },
    ]);
    const root = readFileSync("src/routes/__root.tsx", "utf8");
    expect(root).toContain("...eduRivePreloadLinks()");
    expect(root).toContain("useEffect(() => warmEduRive(), [])");
  });

  /** A minimal document: head links, and whether rel=preload is supported. */
  function fakeDoc(canPreload = true, existing: string[] = []) {
    const links: Array<Record<string, string>> = existing.map((href) => ({ rel: "preload", href }));
    return {
      links,
      createElement: () =>
        ({
          relList: { supports: (r: string) => canPreload && r === "preload" },
          setAttribute(this: Record<string, string>, k: string, v: string) {
            this[k] = v;
          },
        }) as unknown as HTMLLinkElement,
      head: {
        querySelector: (sel: string) => links.find((l) => sel.includes(`href="${l.href}"`)) ?? null,
        appendChild: (el: Record<string, string>) => links.push({ ...el }),
      },
    };
  }

  it("on mount, makes sure both preloads exist (once) instead of fetching them a second time", () => {
    const fetchImpl = vi.fn();
    const doc = fakeDoc(true, [EDU_RIVE_FILE_URL]);
    warmEduRive(doc as never, fetchImpl as never);
    expect(doc.links).toHaveLength(1); // no window: server render
    (globalThis as any).window = {};
    warmEduRive(doc as never, fetchImpl as never);
    warmEduRive(doc as never, fetchImpl as never);
    expect(doc.links.map((l) => l.href)).toEqual([EDU_RIVE_FILE_URL, EDU_RIVE_WASM_URL]);
    expect(doc.links[1]).toMatchObject({ rel: "preload", as: "fetch", crossOrigin: "anonymous", type: "application/wasm", fetchpriority: "low" });
    // fetch() would consume the preload and the runtime would download again.
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("a browser without preload support gets a plain fetch() of both", () => {
    (globalThis as any).window = {};
    const fetchImpl = vi.fn(async () => new Response(new Uint8Array(4)));
    warmEduRive(fakeDoc(false) as never, fetchImpl as never);
    expect(fetchImpl.mock.calls.map((c) => c[0])).toEqual([EDU_RIVE_FILE_URL, EDU_RIVE_WASM_URL]);
  });

  it("never throws: a failing document or fetch is ignored", async () => {
    (globalThis as any).window = {};
    const broken = { createElement: () => { throw new Error("no DOM"); }, head: {} };
    expect(() => warmEduRive(broken as never)).not.toThrow();
    resetEduRiveWarmupForTests();
    const rejecting = vi.fn(() => Promise.reject(new Error("offline")));
    expect(() => warmEduRive(fakeDoc(false) as never, rejecting as never)).not.toThrow();
    await new Promise((r) => setTimeout(r, 0));
    resetEduRiveWarmupForTests();
    const throwing = vi.fn(() => {
      throw new Error("no network");
    });
    expect(() => warmEduRive(fakeDoc(false) as never, throwing as never)).not.toThrow();
    resetEduRiveWarmupForTests();
    expect(() => warmEduRive(undefined, undefined)).not.toThrow();
  });

  it("Vercel serves the hashed runtime immutable and the animation with a long cache", () => {
    const v = JSON.parse(readFileSync("vercel.json", "utf8"));
    const header = (src: string) =>
      v.headers.find((h: { source: string }) => h.source === src)?.headers.find((x: { key: string }) => x.key === "Cache-Control")?.value;
    expect(header("/assets/(.*)")).toBe("public, max-age=31536000, immutable");
    expect(header("/animations/(.*)")).toMatch(/max-age=604800/);
  });
});
