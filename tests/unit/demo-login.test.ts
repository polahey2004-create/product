import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/auth/demo-login/route";
import { resetDemoLoginRateLimitForTests } from "@/lib/auth/demo-login";

const fakeAuthResponse = () => Response.json({
  access_token: "test-access-token",
  refresh_token: "test-refresh-token",
  token_type: "bearer",
  expires_in: 3600,
});

function demoRequest(account: unknown, headers: HeadersInit = {}) {
  return new Request("https://radar.local/api/auth/demo-login", {
    method: "POST",
    headers: { origin: "https://radar.local", "content-type": "application/json", ...headers },
    body: JSON.stringify({ account }),
  });
}

function demoRequestAt(account: unknown, requestUrl: string, origin: string) {
  return new Request(requestUrl, {
    method: "POST",
    headers: { origin, "content-type": "application/json", "x-real-ip": "192.0.2.20" },
    body: JSON.stringify({ account }),
  });
}

describe("demo login route", () => {
  const fetchMock = vi.fn<typeof fetch>();

  beforeEach(() => {
    vi.stubEnv("RADAR_DEMO_LOGIN_ENABLED", "true");
    vi.stubEnv("VERCEL_ENV", "preview");
    vi.stubEnv("RADAR_DEMO_AUTHOR_EMAIL", "author@example.invalid");
    vi.stubEnv("RADAR_DEMO_AUTHOR_PASSWORD", "fictional-author-password");
    vi.stubEnv("RADAR_DEMO_PARTICIPANT_EMAIL", "participant@example.invalid");
    vi.stubEnv("RADAR_DEMO_PARTICIPANT_PASSWORD", "fictional-participant-password");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "http://127.0.0.1:55321");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "fictional-publishable-key");
    fetchMock.mockReset();
    fetchMock.mockImplementation(async (input) => String(input).includes("current_app_role")
      ? Response.json("user")
      : fakeAuthResponse());
    vi.stubGlobal("fetch", fetchMock);
    resetDemoLoginRateLimitForTests();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("creates a normal Supabase password session only for the allowlisted author account", async () => {
    const response = await POST(demoRequest("author", { "x-real-ip": "192.0.2.10" }));

    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(await response.json()).toEqual({ session: {
      access_token: "test-access-token",
      refresh_token: "test-refresh-token",
      token_type: "bearer",
      expires_in: 3600,
    } });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    const [url, options] = fetchMock.mock.calls[0]!;
    expect(String(url)).toBe("http://127.0.0.1:55321/auth/v1/token?grant_type=password");
    expect(JSON.parse(String(options?.body))).toEqual({
      email: "author@example.invalid",
      password: "fictional-author-password",
    });
    const [roleUrl, roleOptions] = fetchMock.mock.calls[1]!;
    expect(String(roleUrl)).toBe("http://127.0.0.1:55321/rest/v1/rpc/current_app_role");
    expect(roleOptions?.headers).toMatchObject({
      apikey: "fictional-publishable-key",
      Authorization: "Bearer test-access-token",
    });
  });

  it("supports the separately configured participant account", async () => {
    const response = await POST(demoRequest("participant", { "x-real-ip": "192.0.2.11" }));
    expect(response.status).toBe(200);
    const [, options] = fetchMock.mock.calls[0]!;
    expect(JSON.parse(String(options?.body))).toEqual({
      email: "participant@example.invalid",
      password: "fictional-participant-password",
    });
  });

  it("is unavailable in Production even when the flag is enabled", async () => {
    vi.stubEnv("VERCEL_ENV", "production");
    const response = await POST(demoRequest("author"));
    expect(response.status).toBe(404);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("rejects identifiers outside the two configured account IDs", async () => {
    const response = await POST(demoRequest("moderator", { "x-real-ip": "192.0.2.12" }));
    expect(response.status).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("rejects an oversized request body before calling Auth", async () => {
    const response = await POST(new Request("https://radar.local/api/auth/demo-login", {
      method: "POST",
      headers: { origin: "https://radar.local", "content-type": "application/json", "x-real-ip": "192.0.2.15" },
      body: `{"account":"author","padding":"${"x".repeat(200)}"}`,
    }));
    expect(response.status).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("requires a same-origin browser request", async () => {
    const noOrigin = await POST(new Request("https://radar.local/api/auth/demo-login", {
      method: "POST", body: JSON.stringify({ account: "author" }),
    }));
    const crossOrigin = await POST(demoRequest("author", { origin: "https://attacker.invalid" }));
    expect(noOrigin.status).toBe(403);
    expect(crossOrigin.status).toBe(403);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("accepts only localhost and 127.0.0.1 aliases on the same local dev origin", async () => {
    vi.stubEnv("NODE_ENV", "development");

    const forward = await POST(demoRequestAt(
      "author",
      "http://localhost:3000/api/auth/demo-login",
      "http://127.0.0.1:3000",
    ));
    const reverse = await POST(demoRequestAt(
      "participant",
      "http://127.0.0.1:3000/api/auth/demo-login",
      "http://localhost:3000",
    ));

    expect(forward.status).toBe(200);
    expect(reverse.status).toBe(200);
    expect(fetchMock).toHaveBeenCalledTimes(4);
  });

  it("rejects local aliases with a different port, a non-loopback host, or outside dev", async () => {
    vi.stubEnv("NODE_ENV", "development");
    const differentPort = await POST(demoRequestAt(
      "author",
      "http://localhost:3000/api/auth/demo-login",
      "http://127.0.0.1:3001",
    ));
    const nonLoopback = await POST(demoRequestAt(
      "author",
      "http://localhost:3000/api/auth/demo-login",
      "http://radar.local:3000",
    ));

    vi.stubEnv("NODE_ENV", "production");
    const outsideDevelopment = await POST(demoRequestAt(
      "author",
      "http://localhost:3000/api/auth/demo-login",
      "http://127.0.0.1:3000",
    ));

    expect(differentPort.status).toBe(403);
    expect(nonLoopback.status).toBe(403);
    expect(outsideDevelopment.status).toBe(403);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("returns a generic error if Auth rejects the configured account", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    fetchMock.mockResolvedValueOnce(Response.json({ message: "private auth detail" }, { status: 400 }));
    const response = await POST(demoRequest("author", { "x-real-ip": "192.0.2.13" }));
    const body = await response.text();
    expect(response.status).toBe(502);
    expect(body).toContain("demo_login_failed");
    expect(body).not.toContain("private auth detail");
    expect(body).not.toContain("fictional-author-password");
    expect(log).toHaveBeenCalledWith("[auth.demo-login] failed", {
      stage: "supabase_password_grant",
      status: 502,
    });
    expect(JSON.stringify(log.mock.calls)).not.toContain("private auth detail");
    log.mockRestore();
  });

  it("refuses to create a demo session for an account whose database role is not user", async () => {
    fetchMock.mockImplementationOnce(async () => fakeAuthResponse());
    fetchMock.mockImplementationOnce(async () => Response.json("moderator"));
    const response = await POST(demoRequest("author", { "x-real-ip": "192.0.2.16" }));
    expect(response.status).toBe(403);
    expect(await response.text()).not.toContain("moderator");
  });

  it("rate limits requests by client address", async () => {
    const responses = [];
    for (let attempt = 0; attempt < 6; attempt += 1) {
      responses.push(await POST(demoRequest("author", { "x-real-ip": "192.0.2.14" })));
    }
    expect(responses.map(({ status }) => status)).toEqual([200, 200, 200, 200, 200, 429]);
    expect(responses[5]?.headers.get("retry-after")).toBeTruthy();
    expect(fetchMock).toHaveBeenCalledTimes(10);
  });
});
