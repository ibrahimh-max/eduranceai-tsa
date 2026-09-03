/** One music decision per document opening, retained across client-side navigation. */
export type WelcomeState = "pending" | "starting" | "playing" | "declined" | "finished" | "failed";
export type AudioStatus = { enabled: boolean; welcomeState: WelcomeState };
type Dependencies = {
  createAudio: (src: string) => HTMLAudioElement;
  storage: Pick<Storage, "getItem" | "setItem">;
  changed: (status: AudioStatus) => void;
};
const SOUND_KEY = "edurance.sound-enabled.v1";

export function createLandingAudio({ createAudio, storage, changed }: Dependencies) {
  const read = (key: string) => {
    try {
      return storage.getItem(key);
    } catch {
      return null;
    }
  };
  const save = (key: string, value: string) => {
    try {
      storage.setItem(key, value);
    } catch {
      /* Keep the in-memory preference. */
    }
  };
  const action = createAudio("/audio/action.wav");
  const welcome = createAudio("/audio/welcome.mp3");
  action.preload = "auto";
  welcome.preload = "auto";
  welcome.loop = false;
  action.volume = 0.65;
  welcome.volume = 0.8;
  let enabled = read(SOUND_KEY) !== "false";
  let welcomeState: WelcomeState = "pending";
  let epoch = 0;
  const status = (): AudioStatus => ({ enabled, welcomeState });
  const emit = () => changed(status());
  const activeWelcome = () => welcomeState === "starting" || welcomeState === "playing";

  const stopWelcome = () => {
    epoch++;
    welcome.pause();
    welcome.currentTime = 0;
    if (activeWelcome()) welcomeState = "finished";
    action.volume = 0.65;
  };
  const failed = (attempt: number) => {
    if (attempt !== epoch || !activeWelcome()) return;
    epoch++;
    welcome.pause();
    welcomeState = "failed";
    action.volume = 0.65;
    emit();
  };
  const chooseWelcome = (accept: boolean) => {
    if (welcomeState !== "pending") return;
    // Consume the decision before playback begins, including rapid double clicks or failures.
    welcomeState = accept ? "starting" : "declined";
    if (!accept) {
      emit();
      return;
    }
    enabled = true;
    save(SOUND_KEY, "true");
    const attempt = ++epoch;
    emit();
    // The opening Play button is the only path that calls play; no autoplay or generic gesture retry.
    try {
      void welcome
        .play()
        .then(() => {
          if (attempt !== epoch || !enabled || welcomeState !== "starting") return;
          welcomeState = "playing";
          action.volume = 0.22;
          emit();
        })
        .catch(() => failed(attempt));
    } catch {
      failed(attempt);
    }
  };
  welcome.addEventListener("ended", () => {
    if (!activeWelcome()) return;
    epoch++;
    welcomeState = "finished";
    action.volume = 0.65;
    emit();
  });
  welcome.addEventListener("error", () => failed(epoch));
  const playAction = () => {
    if (!enabled) return;
    action.volume = activeWelcome() ? 0.22 : 0.65;
    action.pause();
    action.currentTime = 0;
    void action.play().catch(() => {
      /* Sound never delays the action. */
    });
  };
  const stopAll = () => {
    stopWelcome();
    action.pause();
    emit();
  };
  const setEnabled = (value: boolean) => {
    enabled = value;
    save(SOUND_KEY, String(value));
    if (!value) {
      stopWelcome();
      action.pause();
      action.currentTime = 0;
    }
    emit();
  };
  return { status, chooseWelcome, playAction, setEnabled, stopAll };
}

type Engine = ReturnType<typeof createLandingAudio>;
let singleton: Engine | undefined;
const subscribers = new Set<(status: AudioStatus) => void>();
export function landingAudio(): Engine {
  if (!singleton) {
    const safeStorage = {
      getItem: (key: string) => window.localStorage.getItem(key),
      setItem: (key: string, value: string) => window.localStorage.setItem(key, value),
    };
    singleton = createLandingAudio({
      createAudio: (src) => new Audio(src),
      storage: safeStorage,
      changed: (s) => subscribers.forEach((fn) => fn(s)),
    });
  }
  return singleton;
}
export function subscribeAudio(callback: (status: AudioStatus) => void) {
  subscribers.add(callback);
  return () => {
    subscribers.delete(callback);
  };
}
