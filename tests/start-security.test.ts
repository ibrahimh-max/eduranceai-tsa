import { describe, expect, it, vi } from "vitest";
import { csrfSymbol } from "@tanstack/react-start";
import { startInstance } from "../src/start";

describe("TanStack Start request security", () => {
  it("wires the official CSRF middleware for server functions", async () => {
    const options = await startInstance.getOptions();
    const middleware = options.requestMiddleware ?? [];
    const csrf = middleware.find((entry) => csrfSymbol in entry);

    expect(csrf).toBeDefined();
    expect(middleware).toHaveLength(2);

    const next = vi.fn(async () => new Response("ok"));
    const blocked = await csrf!.options.server!({
      handlerType: "serverFn",
      request: new Request("https://edurance.test/_server", {
        method: "POST",
        headers: { Origin: "https://attacker.test" },
      }),
      next,
    } as never);

    expect(blocked).toBeInstanceOf(Response);
    expect((blocked as Response).status).toBe(403);
    expect(next).not.toHaveBeenCalled();
  });

  it("allows same-origin server functions through to the existing middleware chain", async () => {
    const options = await startInstance.getOptions();
    const csrf = (options.requestMiddleware ?? []).find((entry) => csrfSymbol in entry)!;
    const next = vi.fn(async () => new Response("ok"));

    const allowed = await csrf.options.server!({
      handlerType: "serverFn",
      request: new Request("https://edurance.test/_server", {
        method: "POST",
        headers: { Origin: "https://edurance.test" },
      }),
      next,
    } as never);

    expect((allowed as Response).status).toBe(200);
    expect(next).toHaveBeenCalledTimes(1);
  });
});
