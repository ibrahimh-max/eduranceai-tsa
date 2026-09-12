import { beforeEach, expect, it, vi } from "vitest";
import { loadChildMasteryModel } from "./repository";
const mock = vi.hoisted(() => ({ getUser: vi.fn(), from: vi.fn() }));
vi.mock("../../integrations/supabase/client", () => ({
  supabase: { auth: { getUser: mock.getUser }, from: mock.from },
}));
beforeEach(() => {
  mock.getUser.mockReset().mockResolvedValue({ data: { user: { id: "student-a" } }, error: null });
  mock.from.mockReset().mockImplementation(() => {
    const query = {
      select: () => query,
      eq: vi.fn(() => query),
      order: () => query,
      range: async () => ({ data: [], error: null }),
    };
    return query;
  });
});
it("loads only the authenticated owner's evidence through read queries", async () => {
  const result = await loadChildMasteryModel({ asOf: "2026-09-12T12:00:00Z" });
  expect(result.studentId).toBe("student-a");
  expect(result.history).toEqual([]);
  for (const call of mock.from.mock.results)
    expect(call.value.eq).toHaveBeenCalledWith("student_id", "student-a");
});
it("refuses unauthenticated loading before querying evidence", async () => {
  mock.getUser.mockResolvedValue({ data: { user: null }, error: null });
  await expect(loadChildMasteryModel()).rejects.toThrow("authenticated");
  expect(mock.from).not.toHaveBeenCalled();
});
it("rejects an account switch during loading", async () => {
  mock.getUser
    .mockResolvedValueOnce({ data: { user: { id: "student-a" } }, error: null })
    .mockResolvedValueOnce({ data: { user: { id: "student-b" } }, error: null });
  await expect(loadChildMasteryModel()).rejects.toThrow("Auth user changed");
});
it("rejects concurrent mastery changes instead of returning a mixed snapshot", async () => {
  let reads = 0;
  mock.from.mockImplementation((table: string) => {
    const changed = table === "student_skill_mastery" && ++reads > 1;
    const query = {
      select: () => query,
      eq: () => query,
      order: () => query,
      range: async () => ({ data: changed ? [{ updated_at: "changed" }] : [], error: null }),
    };
    return query;
  });
  await expect(loadChildMasteryModel()).rejects.toThrow("Mastery changed");
});
it("propagates read errors rather than returning default mastery", async () => {
  mock.from.mockImplementation(() => {
    const query = {
      select: () => query,
      eq: () => query,
      order: () => query,
      range: async () => ({ data: null, error: new Error("offline") }),
    };
    return query;
  });
  await expect(loadChildMasteryModel()).rejects.toThrow("offline");
});
