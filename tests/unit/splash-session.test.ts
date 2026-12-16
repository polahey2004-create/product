import { AuthSessionMissingError } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";
import { splashAuthErrorDestination } from "@/lib/auth/splash-session";

describe("SplashGate auth error destination", () => {
  it("treats a missing session after sign-out as a normal guest state", () => {
    expect(splashAuthErrorDestination(new AuthSessionMissingError())).toBe("/login");
  });

  it("keeps reporting real auth failures", () => {
    expect(splashAuthErrorDestination(new Error("network unavailable"))).toBe("/login?error=session");
  });
});
