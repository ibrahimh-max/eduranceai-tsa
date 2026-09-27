import { describe, expect, it } from "vitest";
import {
  createOnboardingDraftStore,
  isReadyForAccountSetup,
  ONBOARDING_DRAFT_STORAGE_KEY,
  profilePlacementFromDraft,
} from "./draft";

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
    store.write({ level: "grade_9", grade: 9, childName: "Aanya" });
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

  it("upgrades an in-progress Phase 1 level without losing its answers", () => {
    const storage = memoryStorage();
    storage.setItem(
      ONBOARDING_DRAFT_STORAGE_KEY,
      JSON.stringify({
        version: 1,
        step: "unavailable",
        stage: "high_school",
        level: 9,
        grade: 9,
        childName: "Aanya",
      }),
    );
    expect(createOnboardingDraftStore(storage).read()).toMatchObject({
      step: "child",
      stage: "high_school",
      level: "grade_9",
      grade: 9,
      childName: "Aanya",
    });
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
        level: "grade_10",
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
        level: "kg",
        childName: "Aanya",
        parentName: "Meera",
        email: "m@example.com",
      }),
    ).toBe(true);
  });

  it("completes Starting Out and Building Basics without grade or board", () => {
    const shared = {
      version: 1 as const,
      step: "password" as const,
      childName: "Aanya",
      parentName: "Meera",
      email: "m@example.com",
    };
    const startingOut = { ...shared, stage: "starting_out" as const, level: "pre_k" as const };
    const buildingBasics = {
      ...shared,
      stage: "building_basics" as const,
      level: "grade_4" as const,
    };
    expect(isReadyForAccountSetup(startingOut)).toBe(true);
    expect(profilePlacementFromDraft(startingOut)).toEqual({
      learningStage: "starting_out",
      learningLevel: "pre_k",
      grade: null,
      board: null,
    });
    expect(isReadyForAccountSetup(buildingBasics)).toBe(true);
    expect(profilePlacementFromDraft(buildingBasics)).toEqual({
      learningStage: "building_basics",
      learningLevel: "grade_4",
      grade: null,
      board: null,
    });
  });

  it("still requires supported board data for Grades 6–10", () => {
    const gradeSix = {
      version: 1 as const,
      step: "password" as const,
      stage: "growing_skills" as const,
      level: "grade_6" as const,
      grade: 6 as const,
      childName: "Aanya",
      parentName: "Meera",
      email: "m@example.com",
    };
    expect(isReadyForAccountSetup(gradeSix)).toBe(false);
    expect(isReadyForAccountSetup({ ...gradeSix, board: "CBSE" as const })).toBe(true);
    expect(isReadyForAccountSetup({ ...gradeSix, board: "ICSE" as never })).toBe(false);
  });
});
