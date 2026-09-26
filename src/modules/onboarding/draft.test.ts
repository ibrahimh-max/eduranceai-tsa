import { describe, expect, it } from "vitest";
import { createOnboardingDraftStore, isReadyForAccountSetup } from "./draft";

function memoryStorage() {
  const values = new Map<string, string>();
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => void values.set(key, value),
    removeItem: (key: string) => void values.delete(key),
  };
}

describe("anonymous onboarding draft", () => {
  it("starts at the journey question and persists answers in one browser session", () => {
    const store = createOnboardingDraftStore(memoryStorage());
    expect(store.read()).toEqual({ version: 1, step: "journey" });
    store.write({ stage: "high_school", step: "level" });
    store.write({ level: 9, grade: 9, childName: "Aanya" });
    expect(store.read()).toMatchObject({
      stage: "high_school",
      step: "level",
      grade: 9,
      childName: "Aanya",
    });
  });

  it("binds a contact draft to its normalized email", () => {
    const store = createOnboardingDraftStore(memoryStorage());
    store.write({ email: " Parent@Example.com " });
    expect(store.belongsToEmail("parent@example.com")).toBe(true);
    expect(store.belongsToEmail("other@example.com")).toBe(false);
  });

  it("clears all anonymous personal data after successful setup", () => {
    const store = createOnboardingDraftStore(memoryStorage());
    store.write({ childName: "Aanya", parentName: "Meera", email: "m@example.com", phone: "123" });
    store.clear();
    expect(store.read()).toEqual({ version: 1, step: "journey" });
  });

  it("requires every currently persistable profile field before account setup", () => {
    expect(
      isReadyForAccountSetup({
        version: 1,
        step: "password",
        stage: "high_school",
        level: 10,
        grade: 10,
        board: "CBSE",
        childName: "Aanya",
        parentName: "Meera",
        email: "m@example.com",
      }),
    ).toBe(true);
    expect(
      isReadyForAccountSetup({
        version: 1,
        step: "password",
        stage: "starting_out",
        level: "kindergarten",
        childName: "Aanya",
        parentName: "Meera",
        email: "m@example.com",
      }),
    ).toBe(false);
  });
});
