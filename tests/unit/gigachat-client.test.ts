import { EventEmitter } from "node:events";
import { X509Certificate } from "node:crypto";
import { Agent, type request as httpsRequest } from "node:https";
import { Readable } from "node:stream";
import type { IncomingMessage } from "node:http";
import { describe, expect, it, vi } from "vitest";
import { GIGACHAT_TRUSTED_ROOT_CA } from "@/lib/assistant/gigachat-ca";
import { createGigaChatFetcher, GIGACHAT_MODEL_ID, GigaChatClient, GigaChatError } from "@/lib/assistant/gigachat";

const NOW = Date.parse("2026-12-15T12:00:00+03:00");
const AUTH_KEY = "fictional-authorization-key-for-tests";
const CANDIDATES = [{
  invitation_id: "00000000-0000-4000-8000-000000000001",
  title: "Йога для начинающих",
  category: "Спорт",
  description: "Подходит новичкам.",
  event_at: "2026-12-19T11:00:00+03:00",
  location: "Площадка у метро",
  seats_remaining: 5,
}];

function tokenResponse(value = "fictional-access-token", issuedAt = NOW) {
  return Response.json({ access_token: value, expires_at: Math.floor((issuedAt + 30 * 60_000) / 1000) });
}

function completionResponse(content = '{"recommendations":[]}') {
  return Response.json({ choices: [{ message: { content } }], model: "GigaChat-2:2.0.test" });
}

function makeClient(fetcher: typeof fetch, now = () => NOW) {
  return new GigaChatClient({
    fetcher,
    getAuthorizationKey: () => AUTH_KEY,
    now,
    requestId: () => "00000000-0000-4000-8000-000000000001",
  });
}

describe("GigaChat client", () => {
  it("exchanges the server key for a scoped token and requests validated JSON", async () => {
    const fetcher = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(tokenResponse())
      .mockResolvedValueOnce(completionResponse());
    const client = makeClient(fetcher);

    const result = await client.generateRecommendations("йога для новичков", CANDIDATES);

    expect(result).toEqual({ recommendations: [] });
    expect(fetcher).toHaveBeenCalledTimes(2);
    const [authUrl, authOptions] = fetcher.mock.calls[0]!;
    expect(String(authUrl)).toBe("https://ngw.devices.sberbank.ru:9443/api/v2/oauth");
    expect(authOptions?.method).toBe("POST");
    expect(authOptions?.body).toBe("scope=GIGACHAT_API_PERS");
    expect(authOptions?.headers).toMatchObject({
      Authorization: `Basic ${AUTH_KEY}`,
      "Content-Type": "application/x-www-form-urlencoded",
      RqUID: "00000000-0000-4000-8000-000000000001",
    });

    const [chatUrl, chatOptions] = fetcher.mock.calls[1]!;
    expect(String(chatUrl)).toBe("https://api.giga.chat/v1/chat/completions");
    expect(chatOptions?.headers).toMatchObject({ Authorization: "Bearer fictional-access-token" });
    expect(chatOptions?.cache).toBe("no-store");
    expect(chatOptions).not.toHaveProperty("agent");
    expect(chatOptions).not.toHaveProperty("dispatcher");
    const body = JSON.parse(String(chatOptions?.body)) as Record<string, unknown>;
    expect(body.model).toBe("GigaChat-2");
    expect(body.temperature).toBe(0.0001);
    expect(body).not.toHaveProperty("top_p");
    expect(body).not.toHaveProperty("response_format");
    const messages = body.messages as Array<{ role: string; content: string }>;
    expect(messages[0]?.content).toContain("\"recommendations\"");
    expect(body.messages).toEqual([
      expect.objectContaining({
        role: "system",
        content: expect.stringContaining("Не генерируй пользовательский текст"),
      }),
      expect.objectContaining({ role: "user", content: JSON.stringify({ query: "йога для новичков", conversation_history: [], candidates: CANDIDATES }) }),
    ]);
  });

  it("checks OAuth and the selected model without sending a generation request", async () => {
    const fetcher = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(tokenResponse())
      .mockResolvedValueOnce(Response.json({ data: [{ id: GIGACHAT_MODEL_ID }, { id: "GigaChat" }] }));
    const client = makeClient(fetcher);

    await expect(client.checkModelAvailability()).resolves.toEqual({
      modelId: "GigaChat-2",
      available: true,
    });
    expect(fetcher).toHaveBeenCalledTimes(2);
    expect(String(fetcher.mock.calls[0]?.[0])).toBe("https://ngw.devices.sberbank.ru:9443/api/v2/oauth");
    expect(String(fetcher.mock.calls[1]?.[0])).toBe("https://api.giga.chat/v1/models");
    expect(fetcher.mock.calls[1]?.[1]?.method).toBe("GET");
    expect(fetcher.mock.calls.some(([url]) => String(url).includes("/chat/completions"))).toBe(false);
  });

  it("includes only the bounded role-tagged conversation context in the user payload", async () => {
    const fetcher = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(tokenResponse())
      .mockResolvedValueOnce(completionResponse());
    const client = makeClient(fetcher);
    const history = [
      { role: "user" as const, content: "Хочу на свидание" },
      { role: "assistant" as const, content: "Тебе ближе прогулка или активный отдых?" },
    ];

    await client.generateRecommendations("Что-то романтичное", CANDIDATES, history);

    const requestBody = JSON.parse(String(fetcher.mock.calls[1]?.[1]?.body)) as { messages: Array<{ content: string }> };
    expect(requestBody.messages[1]?.content).toBe(JSON.stringify({
      query: "Что-то романтичное",
      conversation_history: history,
      candidates: CANDIDATES,
    }));
  });

  it("returns unavailable when the selected model is absent from the model catalog", async () => {
    const fetcher = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(tokenResponse())
      .mockResolvedValueOnce(Response.json({ data: [{ id: "GigaChat" }] }));

    await expect(makeClient(fetcher).checkModelAvailability()).resolves.toEqual({
      modelId: "GigaChat-2",
      available: false,
    });
  });

  it("reports safe upstream HTTP status during preflight without reading its body", async () => {
    const fetcher = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(tokenResponse())
      .mockResolvedValueOnce(new Response("private upstream body", { status: 405 }));

    await expect(makeClient(fetcher).checkModelAvailability()).rejects.toMatchObject({
      failure: "unavailable",
      upstreamStatus: 405,
      message: "GigaChat request failed",
    });
  });

  it("reuses an unexpired access token for sequential completions", async () => {
    const fetcher = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(tokenResponse())
      .mockImplementation(async () => completionResponse());
    const client = makeClient(fetcher);

    await client.generateRecommendations("йога", CANDIDATES);
    await client.generateRecommendations("йога", CANDIDATES);

    expect(fetcher).toHaveBeenCalledTimes(3);
    expect(String(fetcher.mock.calls[0]?.[0])).toContain("/api/v2/oauth");
  });

  it("proactively obtains a new token before the cached token expires", async () => {
    let now = NOW;
    const fetcher = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(tokenResponse("fictional-first-token", NOW))
      .mockResolvedValueOnce(completionResponse())
      .mockResolvedValueOnce(tokenResponse("fictional-second-token", NOW + 29.5 * 60_000))
      .mockResolvedValueOnce(completionResponse());
    const client = makeClient(fetcher, () => now);

    await client.generateRecommendations("йога", CANDIDATES);
    now += 29.5 * 60_000;
    await client.generateRecommendations("йога", CANDIDATES);

    expect(fetcher).toHaveBeenCalledTimes(4);
    expect(String(fetcher.mock.calls[2]?.[0])).toContain("/api/v2/oauth");
  });

  it("shares concurrent token acquisition", async () => {
    let releaseToken: ((response: Response) => void) | undefined;
    const fetcher = vi.fn<typeof fetch>().mockImplementation(async (input) => {
      if (String(input).includes("/api/v2/oauth")) {
        return new Promise<Response>((resolve) => { releaseToken = resolve; });
      }
      return completionResponse();
    });
    const client = makeClient(fetcher);

    const first = client.generateRecommendations("йога", CANDIDATES);
    const second = client.generateRecommendations("игры", CANDIDATES);
    await vi.waitFor(() => expect(fetcher).toHaveBeenCalledOnce());
    releaseToken?.(tokenResponse());
    await Promise.all([first, second]);

    expect(fetcher.mock.calls.filter(([url]) => String(url).includes("/api/v2/oauth"))).toHaveLength(1);
    expect(fetcher).toHaveBeenCalledTimes(3);
  });

  it("refreshes the token and retries a completion once after a 401", async () => {
    const fetcher = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(tokenResponse("fictional-expired-token"))
      .mockResolvedValueOnce(new Response(null, { status: 401 }))
      .mockResolvedValueOnce(tokenResponse("fictional-refreshed-token"))
      .mockResolvedValueOnce(completionResponse());
    const client = makeClient(fetcher);

    await client.generateRecommendations("йога", CANDIDATES);

    expect(fetcher).toHaveBeenCalledTimes(4);
    expect(fetcher.mock.calls[3]?.[1]?.headers).toMatchObject({ Authorization: "Bearer fictional-refreshed-token" });
  });

  it("maps provider throttling to a safe typed error with a bounded retry delay", async () => {
    const fetcher = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(tokenResponse())
      .mockResolvedValueOnce(new Response(null, { status: 429, headers: { "retry-after": "9" } }));
    const client = makeClient(fetcher);

    await expect(client.generateRecommendations("йога", CANDIDATES)).rejects.toMatchObject({
      failure: "rate_limit",
      retryAfterSeconds: 9,
    });
  });

  it("never fetches when the server key is missing", async () => {
    const fetcher = vi.fn<typeof fetch>();
    const client = new GigaChatClient({ fetcher, getAuthorizationKey: () => "", now: () => NOW });

    await expect(client.generateRecommendations("йога", CANDIDATES)).rejects.toMatchObject({
      failure: "configuration",
    });
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("maps network timeouts without preserving upstream error details", async () => {
    const fetcher = vi.fn<typeof fetch>().mockRejectedValue(new DOMException("private error details", "TimeoutError"));
    const client = makeClient(fetcher);
    const generation = client.generateRecommendations("йога", CANDIDATES);

    await expect(generation).rejects.toBeInstanceOf(GigaChatError);
    await expect(generation).rejects.toMatchObject({ failure: "timeout" });
  });

  it("keeps a safe transport code for local diagnosis without exposing upstream details", async () => {
    const networkError = Object.assign(new Error(`private detail: ${AUTH_KEY}`), { code: "ENOTFOUND" });
    const fetcher = vi.fn<typeof fetch>().mockRejectedValue(networkError);

    await expect(makeClient(fetcher).checkModelAvailability()).rejects.toMatchObject({
      failure: "unavailable",
      transportCode: "ENOTFOUND",
      message: "GigaChat request failed",
    });
  });

  it("rejects malformed or oversized provider output", async () => {
    const malformed = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(tokenResponse())
      .mockResolvedValueOnce(completionResponse("not JSON"));
    await expect(makeClient(malformed).generateRecommendations("йога", CANDIDATES))
      .rejects.toMatchObject({ failure: "invalid_response" });

    const oversized = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(tokenResponse())
      .mockResolvedValueOnce(new Response("x".repeat(24_001), { status: 200 }));
    await expect(makeClient(oversized).generateRecommendations("йога", CANDIDATES))
      .rejects.toMatchObject({ failure: "invalid_response" });
  });

  it("repairs only one closing parenthesis used in place of an object brace", async () => {
    const content = JSON.stringify({
      speech_act: "recommend",
      recommendations: [{
        invitation_id: CANDIDATES[0]!.invitation_id,
        evidence: [{ field: "title", text: "Йога" }],
      }],
    }).replace('"text":"Йога"}', '"text":"Йога")');
    const fetcher = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(tokenResponse())
      .mockResolvedValueOnce(completionResponse(content));

    await expect(makeClient(fetcher).generateRecommendations("йога", CANDIDATES)).resolves.toEqual({
      speech_act: "recommend",
      recommendations: [{
        invitation_id: CANDIDATES[0]!.invitation_id,
        evidence: [{ field: "title", text: "Йога" }],
      }],
    });
  });

  it("does not repair extra closers or other malformed JSON", async () => {
    const valid = JSON.stringify({ speech_act: "recommend", recommendations: [] });
    const cases = [
      `${valid})`,
      valid.replace('"recommendations":[]', '"recommendations":[)]'),
      valid.replace('"recommendations":[]', '"recommendations":[,]'),
    ];

    for (const content of cases) {
      const fetcher = vi.fn<typeof fetch>()
        .mockResolvedValueOnce(tokenResponse())
        .mockResolvedValueOnce(completionResponse(content));
      await expect(makeClient(fetcher).generateRecommendations("йога", CANDIDATES))
        .rejects.toMatchObject({ failure: "invalid_response" });
    }
  });
});

describe("GigaChat TLS transport", () => {
  it("bundles the expected Russian Trusted Root CA", () => {
    const certificate = new X509Certificate(GIGACHAT_TRUSTED_ROOT_CA);

    expect(certificate.subject).toContain("CN=Russian Trusted Root CA");
    expect(certificate.fingerprint256).toBe("D2:6D:2D:02:31:B7:C3:9F:92:CC:73:85:12:BA:54:10:35:19:E4:40:5D:68:B5:BD:70:3E:97:88:CA:8E:CF:31");
  });

  it("uses the bundled CA only for allowlisted hosts with TLS and hostname checks enabled", async () => {
    const requestImpl = vi.fn((
      _url: URL,
      _options: Record<string, unknown>,
      callback: (response: IncomingMessage) => void,
    ) => {
      const request = new EventEmitter() as EventEmitter & { end: ReturnType<typeof vi.fn> };
      request.end = vi.fn(() => {
        const response = Object.assign(Readable.from([Buffer.from('{"data":[]}')]), {
          statusCode: 200,
          statusMessage: "OK",
          headers: { "content-type": "application/json" },
        }) as IncomingMessage;
        callback(response);
      });
      return request;
    });
    const fetcher = createGigaChatFetcher(requestImpl as unknown as typeof httpsRequest);

    const response = await fetcher("https://api.giga.chat/v1/models", { method: "GET" });
    expect(await response.json()).toEqual({ data: [] });

    const options = requestImpl.mock.calls[0]?.[1];
    expect(options?.servername).toBe("api.giga.chat");
    expect(options?.rejectUnauthorized).toBe(true);
    expect(options?.agent).toBeInstanceOf(Agent);
    expect((options?.agent as Agent).options.ca).toBe(GIGACHAT_TRUSTED_ROOT_CA);
  });

  it("rejects URLs outside the exact official endpoint allowlist before networking", async () => {
    const requestImpl = vi.fn();
    const fetcher = createGigaChatFetcher(requestImpl as unknown as typeof httpsRequest);

    await expect(fetcher("https://example.com/v1/models")).rejects.toThrow("Unsupported GigaChat endpoint");
    await expect(fetcher("https://api.giga.chat/v1/models?redirect=https://example.com")).rejects.toThrow(
      "Unsupported GigaChat endpoint",
    );
    expect(requestImpl).not.toHaveBeenCalled();
  });
});
