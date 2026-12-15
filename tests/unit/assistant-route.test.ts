import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { rpc, getUser, generateRecommendations, createClient } = vi.hoisted(() => ({
  rpc: vi.fn(),
  getUser: vi.fn(),
  generateRecommendations: vi.fn(),
  createClient: vi.fn(),
}));

vi.mock("@supabase/supabase-js", () => ({
  createClient,
}));

vi.mock("@/lib/assistant/gigachat", () => ({
  generateGigaChatRecommendations: generateRecommendations,
  GigaChatError: class MockGigaChatError extends Error {
    failure = "unavailable";
    retryAfterSeconds = undefined;
  },
}));

import { POST } from "@/app/api/assistant/recommend/route";
import { resetAssistantRequestGuardsForTests } from "@/lib/assistant/request-guard";

const EVENT_ID = "00000000-0000-4000-8000-000000000001";

function feedRow(overrides: Record<string, unknown> = {}) {
  return {
    invitation_id: EVENT_ID,
    title: "Йога для начинающих",
    description: "Подходит новичкам.",
    category: "Спорт · йога",
    event_at: "2026-12-19T11:00:00+03:00",
    location: "Площадка у м. Парк культуры",
    max_participants: 8,
    status: "published",
    created_at: "2026-11-01T10:00:00+03:00",
    updated_at: "2026-11-01T10:00:00+03:00",
    author_username: "Private Organizer",
    author_avatar_url: "https://example.test/avatar.png",
    participant_count: 3,
    ...overrides,
  };
}

function makeRequest(query: unknown, headers: HeadersInit = {}) {
  return new Request("https://radar.local/api/assistant/recommend", {
    method: "POST",
    headers: {
      authorization: "Bearer fictional-user-access-token",
      "content-type": "application/json",
      ...headers,
    },
    body: JSON.stringify({ query }),
  });
}

function validOutput() {
  return { recommendations: [{
    invitation_id: EVENT_ID,
    reason_type: "interest",
    evidence: [{ field: "title", text: "Йога" }],
  }] };
}

describe("POST /api/assistant/recommend", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://supabase.example.test");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "fictional-publishable-key");
    getUser.mockResolvedValue({ data: { user: { id: "user-123", email: "private@example.test" } }, error: null });
    rpc.mockResolvedValue({ data: [feedRow()], error: null });
    generateRecommendations.mockResolvedValue(validOutput());
    createClient.mockReturnValue({ auth: { getUser }, rpc });
    resetAssistantRequestGuardsForTests();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("uses a verified Supabase bearer session before fetching the feed or calling the model", async () => {
    const response = await POST(makeRequest("ищу йогу", { authorization: "Bearer fictional-user-access-token" }));

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ status: "recommendations" });
    expect(getUser).toHaveBeenCalledWith("fictional-user-access-token");
    expect(rpc).toHaveBeenCalledWith("get_invitation_feed");
    expect(generateRecommendations).toHaveBeenCalledOnce();
  });

  it("rejects a missing bearer token without touching Supabase", async () => {
    const response = await POST(makeRequest("ищу йогу", { authorization: "" }));

    expect(response.status).toBe(401);
    expect(await response.json()).toMatchObject({ error: "unauthorized" });
    expect(createClient).not.toHaveBeenCalled();
    expect(generateRecommendations).not.toHaveBeenCalled();
  });

  it("rejects an invalid session without reading the feed", async () => {
    getUser.mockResolvedValueOnce({ data: { user: null }, error: { status: 401, message: "private auth details" } });

    const response = await POST(makeRequest("ищу йогу"));

    expect(response.status).toBe(401);
    expect(rpc).not.toHaveBeenCalled();
    expect(generateRecommendations).not.toHaveBeenCalled();
    expect(await response.text()).not.toContain("private auth details");
  });

  it("returns only canonical event fields after server-side ID validation", async () => {
    const response = await POST(makeRequest("ищу йогу"));

    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(await response.json()).toEqual({
      status: "recommendations",
      message: "Нашёл подходящие мероприятия.",
      recommendations: [{
        event: {
          invitation_id: EVENT_ID,
          title: "Йога для начинающих",
          category: "Спорт · йога",
          event_at: "2026-12-19T11:00:00+03:00",
          location: "Площадка у м. Парк культуры",
          participant_count: 3,
          max_participants: 8,
        },
        reason: "Совпадает по теме: «Йога».",
      }],
    });
    expect(generateRecommendations.mock.calls[0]?.[0]).toBe("ищу йогу");
    expect(generateRecommendations.mock.calls[0]?.[1][0]).not.toHaveProperty("author_username");
    expect(generateRecommendations.mock.calls[0]?.[1][0]).not.toHaveProperty("author_avatar_url");
  });

  it("strips user and organizer personal details from the model context", async () => {
    rpc.mockResolvedValueOnce({ data: [feedRow({
      title: "Настольные игры",
      description: "Ведущий объяснит правила. Алексей Иванов, organizer@example.test, +7 900 000-00-00; Тестовая улица, 7.",
      location: "Улица Тестовая, 7, Москва",
    })], error: null });
    generateRecommendations.mockResolvedValueOnce({
      recommendations: [{
        invitation_id: EVENT_ID,
        reason_type: "event_details",
        evidence: [{ field: "description", text: "Ведущий объяснит правила" }],
      }],
    });

    const response = await POST(makeRequest(
      "Ищу настольные игры. Меня зовут Мария Тестова; test-user@example.test, +7 900 111-22-33. По адресу Лесная 99, хочу в субботу.",
    ));
    const [query, candidates] = generateRecommendations.mock.calls[0]!;
    const sent = JSON.stringify({ query, candidates });

    expect(response.status).toBe(200);
    for (const privateValue of ["Мария Тестова", "test-user@example.test", "+7 900", "Лесная 99", "Алексей Иванов", "organizer@example.test", "Тестовая улица", "Улица Тестовая"]) {
      expect(sent).not.toContain(privateValue);
    }
    expect(sent).toContain("Ведущий объяснит правила");
  });

  it("does not query Supabase or the model for a blank request", async () => {
    const response = await POST(makeRequest("   "));

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ status: "clarification", recommendations: [] });
    expect(rpc).not.toHaveBeenCalled();
    expect(generateRecommendations).not.toHaveBeenCalled();
  });

  it("rejects query and body size limits before reading the event feed", async () => {
    const longQuery = await POST(makeRequest("йога".repeat(126)));
    const oversizedBody = await POST(new Request("https://radar.local/api/assistant/recommend", {
      method: "POST",
      headers: { authorization: "Bearer fictional-user-access-token", "content-type": "application/json" },
      body: `{"query":"${"x".repeat(5_000)}"}`,
    }));

    expect(longQuery.status).toBe(413);
    expect(oversizedBody.status).toBe(413);
    expect(rpc).not.toHaveBeenCalled();
    expect(generateRecommendations).not.toHaveBeenCalled();
  });

  it("returns an empty result without a generation call when the feed has no open future events", async () => {
    rpc.mockResolvedValueOnce({ data: [
      feedRow({ event_at: "2026-12-14T11:00:00+03:00" }),
      feedRow({ invitation_id: "00000000-0000-4000-8000-000000000002", participant_count: 8 }),
    ], error: null });

    const response = await POST(makeRequest("ищу йогу"));

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ status: "no_events", recommendations: [] });
    expect(generateRecommendations).not.toHaveBeenCalled();
  });

  it("rejects an invented or stale model ID instead of returning a partial result", async () => {
    generateRecommendations.mockResolvedValueOnce({ recommendations: [{
      invitation_id: "00000000-0000-4000-8000-000000000099",
      reason_type: "interest",
      evidence: [{ field: "title", text: "Йога" }],
    }] });
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);

    const response = await POST(makeRequest("ищу йогу"));

    expect(response.status).toBe(502);
    expect(await response.text()).not.toContain("00000000-0000-4000-8000-000000000099");
    expect(log).toHaveBeenCalledWith("[assistant.recommend] request failed", { stage: "model_output_validation" });
  });

  it("coalesces concurrent identical requests to one feed and generation call", async () => {
    let finishGeneration: ((value: unknown) => void) | undefined;
    generateRecommendations.mockImplementationOnce(() => new Promise((resolve) => {
      finishGeneration = resolve;
    }));

    const first = POST(makeRequest("ищу йогу"));
    const second = POST(makeRequest("ищу йогу"));
    await vi.waitFor(() => expect(generateRecommendations).toHaveBeenCalledOnce());
    finishGeneration?.(validOutput());
    const responses = await Promise.all([first, second]);

    expect(responses.map(({ status }) => status)).toEqual([200, 200]);
    expect(rpc).toHaveBeenCalledOnce();
    expect(generateRecommendations).toHaveBeenCalledOnce();
  });

  it("rejects a second distinct generation while the single personal API stream is busy", async () => {
    let finishGeneration: ((value: unknown) => void) | undefined;
    generateRecommendations.mockImplementationOnce(() => new Promise((resolve) => {
      finishGeneration = resolve;
    }));

    const first = POST(makeRequest("ищу йогу"));
    await vi.waitFor(() => expect(generateRecommendations).toHaveBeenCalledOnce());
    const second = await POST(makeRequest("ищу настольные игры"));
    finishGeneration?.(validOutput());
    const firstResponse = await first;

    expect(second.status).toBe(503);
    expect(second.headers.get("retry-after")).toBe("2");
    expect(firstResponse.status).toBe(200);
    expect(rpc).toHaveBeenCalledOnce();
    expect(generateRecommendations).toHaveBeenCalledOnce();
  });

  it("rate limits repeated authenticated requests and returns Retry-After", async () => {
    const responses = [];
    generateRecommendations.mockResolvedValue({ recommendations: [] });
    for (let attempt = 0; attempt < 6; attempt += 1) {
      responses.push(await POST(makeRequest("ищу йогу")));
    }

    expect(responses.map(({ status }) => status)).toEqual([200, 200, 200, 200, 200, 429]);
    expect(responses[5]?.headers.get("retry-after")).toBeTruthy();
    expect(generateRecommendations).toHaveBeenCalledTimes(5);
  });

  it("does not reveal internal feed or provider details in response or logs", async () => {
    rpc.mockResolvedValueOnce({ data: null, error: { message: "private feed text secret-token" } });
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);

    const response = await POST(makeRequest("ищу йогу"));
    const body = await response.text();
    const logs = JSON.stringify(log.mock.calls);

    expect(response.status).toBe(503);
    expect(body).not.toContain("secret-token");
    expect(body).not.toContain("private feed text");
    expect(logs).not.toContain("secret-token");
    expect(logs).not.toContain("private feed text");
  });
});
