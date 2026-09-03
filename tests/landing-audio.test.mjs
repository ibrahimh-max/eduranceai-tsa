import fs from "node:fs";
import assert from "node:assert/strict";
import test from "node:test";
import ts from "typescript";

const source = fs.readFileSync(new URL("../src/lib/landing-audio.ts", import.meta.url), "utf8");
const js = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
}).outputText;
const { createLandingAudio } = await import(
  "data:text/javascript;base64," + Buffer.from(js).toString("base64")
);
const flush = async () => {
  await Promise.resolve();
  await Promise.resolve();
};

class FakeAudio {
  paused = true;
  currentTime = 0;
  calls = 0;
  error = null;
  failure = null;
  thrownFailure = null;
  events = {};
  loads = 0;
  deferred = null;
  play() {
    this.calls++;
    if (this.thrownFailure) throw this.thrownFailure;
    if (this.failure) return Promise.reject(this.failure);
    this.paused = false;
    return this.deferred ?? Promise.resolve();
  }
  pause() {
    this.paused = true;
  }
  load() {
    this.loads++;
    this.error = null;
  }
  addEventListener(name, fn) {
    this.events[name] = fn;
  }
  end() {
    this.paused = true;
    this.events.ended?.();
  }
}
function harness(storage) {
  const media = [],
    updates = [],
    values = new Map();
  storage ??= {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
  };
  const engine = createLandingAudio({
    createAudio: () => {
      const a = new FakeAudio();
      media.push(a);
      return a;
    },
    storage,
    changed: (status) => updates.push(status),
  });
  return { engine, action: media[0], welcome: media[1], storage, updates };
}

test("opening the page and clicking ordinary controls never starts welcome music", () => {
  const h = harness();
  assert.equal(h.engine.status().welcomeState, "pending");
  h.engine.playAction();
  h.engine.setEnabled(false);
  h.engine.setEnabled(true);
  assert.equal(h.welcome.calls, 0);
  assert.equal(h.engine.status().welcomeState, "pending");
  assert.equal("replayWelcome" in h.engine, false);
});

test("No consumes the decision; later clicks, unmuting and Yes cannot reopen it", async () => {
  const h = harness();
  h.engine.chooseWelcome(false);
  h.engine.playAction();
  h.engine.setEnabled(false);
  h.engine.setEnabled(true);
  h.engine.chooseWelcome(true);
  h.engine.stopAll();
  await flush();
  assert.equal(h.welcome.calls, 0);
  assert.equal(h.engine.status().welcomeState, "declined");
});

test("Yes starts synchronously once, even with double clicks, and never loops or replays", async () => {
  const h = harness();
  h.engine.chooseWelcome(true);
  assert.equal(h.welcome.calls, 1);
  assert.equal(h.welcome.loop, false);
  h.engine.chooseWelcome(true);
  await flush();
  assert.equal(h.engine.status().welcomeState, "playing");
  h.welcome.end();
  h.engine.chooseWelcome(true);
  h.engine.playAction();
  assert.equal(h.welcome.calls, 1);
  assert.equal(h.engine.status().welcomeState, "finished");
});

test("welcome playback remains active across entry transition and ordinary landing updates", async () => {
  const h = harness();
  h.engine.chooseWelcome(true);
  await flush();
  h.welcome.currentTime = 1;

  // These reads represent the entry-to-landing render and a later landing rerender.
  assert.equal(h.engine.status().welcomeState, "playing");
  assert.equal(h.engine.status().welcomeState, "playing");
  assert.equal(h.welcome.paused, false);
  assert.equal(h.welcome.currentTime, 1);
});

test("welcome playback is allowed to continue until its natural ended event", async () => {
  const h = harness();
  h.engine.chooseWelcome(true);
  await flush();
  assert.equal(h.engine.status().welcomeState, "playing");
  assert.equal(h.welcome.paused, false);

  h.welcome.end();
  assert.equal(h.engine.status().welcomeState, "finished");
  assert.equal(h.welcome.paused, true);
});

test("leaving the welcome route stops and rewinds the welcome track", async () => {
  const h = harness();
  h.engine.chooseWelcome(true);
  await flush();
  h.welcome.currentTime = 4;

  h.engine.stopAll();
  assert.equal(h.welcome.paused, true);
  assert.equal(h.welcome.currentTime, 0);
  assert.equal(h.engine.status().welcomeState, "finished");
});

test("important buttons preserve the accepted music and restart only their short sound", async () => {
  const h = harness();
  h.engine.chooseWelcome(true);
  await flush();
  h.welcome.currentTime = 3;
  h.engine.playAction();
  h.action.currentTime = 0.2;
  h.engine.playAction();
  assert.equal(h.welcome.currentTime, 3);
  assert.equal(h.welcome.paused, false);
  assert.equal(h.welcome.calls, 1);
  assert.equal(h.action.calls, 2);
  assert.equal(h.action.currentTime, 0);
  assert.equal(h.action.volume, 0.22);
  h.welcome.end();
  assert.equal(h.action.volume, 0.65);
});

test("mute or leaving the tab ends music without any later resume", async () => {
  for (const stop of ["mute", "hidden"]) {
    const h = harness();
    h.engine.chooseWelcome(true);
    await flush();
    if (stop === "mute") h.engine.setEnabled(false);
    else h.engine.stopAll();
    h.engine.setEnabled(true);
    h.engine.chooseWelcome(true);
    h.engine.playAction();
    assert.equal(h.welcome.paused, true);
    assert.equal(h.welcome.calls, 1);
    assert.equal(h.engine.status().welcomeState, "finished");
  }
});

test("a blocked or failed playback has no retry or replay path", async () => {
  const h = harness();
  h.welcome.failure = new DOMException("Blocked", "NotAllowedError");
  h.engine.chooseWelcome(true);
  await flush();
  assert.equal(h.engine.status().welcomeState, "failed");
  h.welcome.failure = null;
  h.engine.chooseWelcome(true);
  h.engine.playAction();
  assert.equal(h.welcome.calls, 1);
  assert.equal(h.engine.status().welcomeState, "failed");
});

test("a synchronous welcome audio failure cannot block the landing interaction", () => {
  const h = harness();
  h.welcome.thrownFailure = new DOMException("Unavailable", "NotSupportedError");
  let entered = false;

  assert.doesNotThrow(() => {
    h.engine.chooseWelcome(true);
    entered = true;
  });
  assert.equal(entered, true);
  assert.equal(h.engine.status().welcomeState, "failed");
});

test("late playback promises and media events cannot override Stop", async () => {
  const h = harness();
  let resolve;
  h.welcome.deferred = new Promise((r) => {
    resolve = r;
  });
  h.engine.chooseWelcome(true);
  h.engine.stopAll();
  resolve();
  await flush();
  h.welcome.events.error();
  h.welcome.end();
  assert.equal(h.engine.status().welcomeState, "finished");
  assert.equal(h.welcome.paused, true);
});

test("a fresh document asks again while retaining only the sound preference", async () => {
  const h = harness();
  h.storage.setItem("edurance.welcome-played.v1", "true");
  h.engine.chooseWelcome(false);
  h.engine.setEnabled(false);
  const reopened = harness(h.storage);
  assert.equal(reopened.engine.status().welcomeState, "pending");
  assert.equal(reopened.engine.status().enabled, false);
  assert.equal(reopened.welcome.calls, 0);
  reopened.engine.chooseWelcome(true);
  await flush();
  assert.equal(reopened.engine.status().welcomeState, "playing");
});

test("blocked storage and unavailable button audio do not affect the music decision", async () => {
  const h = harness({
    getItem: () => {
      throw Error("Blocked");
    },
    setItem: () => {
      throw Error("Blocked");
    },
  });
  h.action.failure = new Error("Unavailable");
  h.engine.playAction();
  await flush();
  assert.equal(h.welcome.calls, 0);
  h.engine.chooseWelcome(true);
  await flush();
  assert.equal(h.engine.status().welcomeState, "playing");
});

test("robot subscribers are notified when music starts and whenever it stops", async () => {
  for (const stop of ["ended", "mute", "hidden", "error"]) {
    const h = harness();
    h.engine.chooseWelcome(true);
    await flush();
    assert.equal(h.updates.at(-1).welcomeState, "playing");
    h.engine.playAction();
    assert.equal(h.updates.at(-1).welcomeState, "playing");
    if (stop === "ended") h.welcome.end();
    if (stop === "mute") h.engine.setEnabled(false);
    if (stop === "hidden") h.engine.stopAll();
    if (stop === "error") h.welcome.events.error();
    assert.equal(h.updates.at(-1).welcomeState, stop === "error" ? "failed" : "finished");
    h.engine.playAction();
    assert.notEqual(h.updates.at(-1).welcomeState, "playing");
  }
  const silent = harness();
  silent.engine.chooseWelcome(false);
  assert.equal(silent.updates.at(-1).welcomeState, "declined");
});
