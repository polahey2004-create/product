import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { rpc } = vi.hoisted(() => ({ rpc: vi.fn() }));

vi.mock("@supabase/supabase-js", () => ({
  createClient: vi.fn(() => ({ rpc })),
}));

import { createClient } from "@supabase/supabase-js";
import { GET } from "@/app/api/invitations/feed/route";

describe("public invitation feed route", () => {
  let logError: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://local-test.invalid");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "local-publishable-test-key");
    logError = vi.spyOn(console, "error").mockImplementation(() => undefined);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    logError.mockRestore();
  });

  it("returns the same empty public feed without caching it", async () => {
    rpc.mockResolvedValue({ data: null, error: null });

    const response = await GET();

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual([]);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(createClient).toHaveBeenCalledWith(
      "https://local-test.invalid",
      "local-publishable-test-key",
      { auth: { autoRefreshToken: false, detectSessionInUrl: false, persistSession: false } },
    );
    expect(rpc).toHaveBeenCalledOnce();
    expect(rpc).toHaveBeenCalledWith("get_invitation_feed");
  });

  it("logs only fixed diagnostics and returns a generic response on upstream failure", async () => {
    rpc.mockResolvedValue({
      data: null,
      error: {
        name: "PostgrestError",
        code: "PGRST000",
        status: 503,
        message: "private@example.test password=secret query=private text",
      },
    });

    const response = await GET();
    const responseBody = await response.text();
    const logOutput = JSON.stringify(logError.mock.calls);

    expect(response.status).toBe(503);
    expect(responseBody).toContain("invitation_feed_unavailable");
    expect(responseBody).not.toContain("private@example.test");
    expect(responseBody).not.toContain("secret");
    expect(logError).toHaveBeenCalledWith("[forum.feed] get_invitation_feed failed", {
      errorType: "PostgrestError",
      status: 503,
      code: "PGRST000",
    });
    expect(logOutput).not.toContain("private@example.test");
    expect(logOutput).not.toContain("secret");
    expect(logOutput).not.toContain("private text");
  });

  it("does not call Supabase or include configuration values in the log when config is missing", async () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "");

    const response = await GET();

    expect(response.status).toBe(503);
    expect(createClient).not.toHaveBeenCalled();
    expect(logError).toHaveBeenCalledWith("[forum.feed] Supabase public configuration is missing");
  });
});
