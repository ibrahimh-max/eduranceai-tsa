import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  appRedirectUrl,
  clearRecoverySession,
  hasAuthCallbackError,
  isRecoverySession,
  isValidEmail,
  isProviderVerified,
  markRecoverySession,
  markVerificationResent,
  requestPasswordRecovery,
  requiresEmailConfirmation,
  resendVerificationEmail,
  secondsUntilVerificationResend,
  updateRecoveryPassword,
  validatePasswordConfirmation,
} from "./authLifecycle";

function memoryStorage(): Storage {
  const values = new Map<string, string>();
  return {
    get length() {
      return values.size;
    },
    clear: () => values.clear(),
    getItem: (key) => values.get(key) ?? null,
    key: (index) => [...values.keys()][index] ?? null,
    removeItem: (key) => void values.delete(key),
    setItem: (key, value) => void values.set(key, value),
  };
}

beforeEach(() => {
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: {
      sessionStorage: memoryStorage(),
      location: { origin: "https://app.edurance.test" },
    },
  });
});

describe("auth lifecycle", () => {
  it("validates recovery email input without accepting malformed addresses", () => {
    expect(isValidEmail(" parent@example.com ")).toBe(true);
    expect(isValidEmail("parent")).toBe(false);
    expect(isValidEmail("parent@example")).toBe(false);
  });

  it("keeps callback destinations on the current origin", () => {
    expect(appRedirectUrl("/reset-password")).toBe("https://app.edurance.test/reset-password");
    expect(appRedirectUrl("https://evil.example/reset")).toBe("https://app.edurance.test/");
    expect(appRedirectUrl("//evil.example/reset")).toBe("https://app.edurance.test/");
  });

  it("requests a Supabase recovery email with the supported callback", async () => {
    const resetPasswordForEmail = vi.fn().mockResolvedValue({ data: {}, error: null });
    await requestPasswordRecovery(" parent@example.com ", { resetPasswordForEmail } as never);
    expect(resetPasswordForEmail).toHaveBeenCalledWith("parent@example.com", {
      redirectTo: "https://app.edurance.test/reset-password",
    });
  });

  it("surfaces provider failures to the neutral route error state", async () => {
    const resetPasswordForEmail = vi
      .fn()
      .mockResolvedValue({ data: null, error: new Error("private provider detail") });
    await expect(
      requestPasswordRecovery("parent@example.com", { resetPasswordForEmail } as never),
    ).rejects.toThrow();
  });

  it("uses the signup resend API and exact verification callback", async () => {
    const resend = vi.fn().mockResolvedValue({ data: {}, error: null });
    await resendVerificationEmail("parent@example.com", { resend } as never);
    expect(resend).toHaveBeenCalledWith({
      type: "signup",
      email: "parent@example.com",
      options: {
        emailRedirectTo: "https://app.edurance.test/verify-email?redirect=/signup?step=preparing",
      },
    });
  });

  it("reports resend provider failures without converting them to verification", async () => {
    const resend = vi.fn().mockResolvedValue({
      data: null,
      error: new Error("private provider detail"),
    });
    await expect(
      resendVerificationEmail("parent@example.com", { resend } as never),
    ).rejects.toThrow();
  });

  it("throttles verification resend attempts for sixty seconds", () => {
    markVerificationResent(10_000);
    expect(secondsUntilVerificationResend(10_000)).toBe(60);
    expect(secondsUntilVerificationResend(69_001)).toBe(1);
    expect(secondsUntilVerificationResend(70_000)).toBe(0);
  });

  it("authorizes password updates only with the matching recovery uid marker", () => {
    markRecoverySession("recovery-user");
    expect(isRecoverySession("recovery-user")).toBe(true);
    expect(isRecoverySession("another-user")).toBe(false);
    clearRecoverySession();
    expect(isRecoverySession("recovery-user")).toBe(false);
  });

  it("updates passwords through Supabase instead of manipulating tokens", async () => {
    const updateUser = vi.fn().mockResolvedValue({ data: {}, error: null });
    await updateRecoveryPassword("Strong1!", { updateUser } as never);
    expect(updateUser).toHaveBeenCalledWith({ password: "Strong1!" });
  });

  it("enforces the existing password policy and matching confirmation", () => {
    expect(validatePasswordConfirmation("weak", "weak").ok).toBe(false);
    expect(validatePasswordConfirmation("Strong1!", "Different1!")).toEqual({
      ok: false,
      message: "Passwords don't match.",
    });
    expect(validatePasswordConfirmation("Strong1!", "Strong1!")).toEqual({
      ok: true,
      message: null,
    });
  });

  it("only treats provider-confirmed user metadata as verified", () => {
    expect(isProviderVerified({ email_confirmed_at: "2026-09-30T00:00:00Z" })).toBe(true);
    expect(isProviderVerified({ email_confirmed_at: null })).toBe(false);
    expect(isProviderVerified(null)).toBe(false);
  });

  it("recognizes invalid callback errors in both query and hash formats", () => {
    expect(hasAuthCallbackError({ search: "?error=access_denied", hash: "" } as Location)).toBe(
      true,
    );
    expect(hasAuthCallbackError({ search: "", hash: "#error_code=otp_expired" } as Location)).toBe(
      true,
    );
    expect(hasAuthCallbackError({ search: "?code=valid", hash: "" } as Location)).toBe(false);
  });

  it("branches signup according to the real session returned by Supabase", () => {
    expect(requiresEmailConfirmation({ hasSession: false })).toBe(true);
    expect(requiresEmailConfirmation({ hasSession: true })).toBe(false);
  });
});
