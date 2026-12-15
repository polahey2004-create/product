import { randomUUID } from "node:crypto";
import { ASSISTANT_SYSTEM_PROMPT } from "@/lib/assistant/prompt";
import type { AssistantCandidate } from "@/lib/assistant/core";

const AUTH_URL = "https://ngw.devices.sberbank.ru:9443/api/v2/oauth";
const CHAT_URL = "https://api.giga.chat/v1/chat/completions";
const MODEL_ID = "GigaChat-2";
const SCOPE = "GIGACHAT_API_PERS";
const TOKEN_TIMEOUT_MS = 8_000;
const CHAT_TIMEOUT_MS = 20_000;
const TOKEN_REFRESH_MARGIN_MS = 45_000;
const MAX_TOKEN_RESPONSE_BYTES = 8_000;
const MAX_MODEL_RESPONSE_BYTES = 24_000;

export type GigaChatFailure = "configuration" | "timeout" | "rate_limit" | "unauthorized" | "unavailable" | "invalid_response";

export class GigaChatError extends Error {
  constructor(
    readonly failure: GigaChatFailure,
    readonly retryAfterSeconds?: number,
  ) {
    super("GigaChat request failed");
    this.name = "GigaChatError";
  }
}

type CachedAccessToken = { value: string; expiresAt: number };

type GigaChatClientOptions = {
  fetcher?: typeof fetch;
  getAuthorizationKey?: () => string | undefined;
  now?: () => number;
  requestId?: () => string;
};

function safeRetryAfter(value: string | null) {
  if (!value || !/^\d{1,4}$/.test(value)) return undefined;
  const seconds = Number(value);
  return seconds >= 1 && seconds <= 300 ? seconds : undefined;
}

function isTimeout(error: unknown) {
  return error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError");
}

async function readLimitedText(response: Response, maxBytes: number) {
  if (!response.body) return "";
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let length = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      length += value.byteLength;
      if (length > maxBytes) {
        await reader.cancel();
        throw new GigaChatError("invalid_response");
      }
      chunks.push(value);
    }
  } catch (error) {
    if (error instanceof GigaChatError) throw error;
    if (isTimeout(error)) throw new GigaChatError("timeout");
    if (length > maxBytes) throw new GigaChatError("invalid_response");
    throw new GigaChatError("invalid_response");
  } finally {
    reader.releaseLock();
  }

  const bytes = new Uint8Array(length);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    throw new GigaChatError("invalid_response");
  }
}

async function parseJson(response: Response) {
  const raw = await readLimitedText(response, MAX_TOKEN_RESPONSE_BYTES);
  try {
    return JSON.parse(raw) as unknown;
  } catch {
    throw new GigaChatError("invalid_response");
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === "object" && !Array.isArray(value));
}

export class GigaChatClient {
  private readonly fetcher: typeof fetch;
  private readonly getAuthorizationKey: () => string | undefined;
  private readonly now: () => number;
  private readonly requestId: () => string;
  private accessToken: CachedAccessToken | undefined;
  private tokenRequest: Promise<CachedAccessToken> | undefined;

  constructor(options: GigaChatClientOptions = {}) {
    this.fetcher = options.fetcher ?? fetch;
    this.getAuthorizationKey = options.getAuthorizationKey ?? (() => process.env.GIGACHAT_AUTH_KEY);
    this.now = options.now ?? Date.now;
    this.requestId = options.requestId ?? randomUUID;
  }

  private async request(url: string, init: RequestInit, timeoutMs: number) {
    try {
      return await this.fetcher(url, {
        ...init,
        cache: "no-store",
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch (error) {
      throw new GigaChatError(isTimeout(error) ? "timeout" : "unavailable");
    }
  }

  private async fetchAccessToken(): Promise<CachedAccessToken> {
    const authorizationKey = this.getAuthorizationKey()?.trim();
    if (!authorizationKey) throw new GigaChatError("configuration");

    const response = await this.request(AUTH_URL, {
      method: "POST",
      headers: {
        Authorization: `Basic ${authorizationKey}`,
        "Content-Type": "application/x-www-form-urlencoded",
        Accept: "application/json",
        RqUID: this.requestId(),
      },
      body: new URLSearchParams({ scope: SCOPE }).toString(),
    }, TOKEN_TIMEOUT_MS);

    if (response.status === 401 || response.status === 403) {
      throw new GigaChatError("unauthorized");
    }
    if (response.status === 429) {
      throw new GigaChatError("rate_limit", safeRetryAfter(response.headers.get("retry-after")));
    }
    if (!response.ok) throw new GigaChatError("unavailable");

    const body = await parseJson(response);
    if (!isRecord(body) || typeof body.access_token !== "string"
      || body.access_token.length < 20 || typeof body.expires_at !== "number"
      || !Number.isFinite(body.expires_at)) {
      throw new GigaChatError("invalid_response");
    }

    const expiresAt = body.expires_at * 1000;
    if (expiresAt <= this.now() + TOKEN_REFRESH_MARGIN_MS) {
      throw new GigaChatError("invalid_response");
    }
    return { value: body.access_token, expiresAt };
  }

  private async getAccessToken(forceRefresh = false) {
    if (forceRefresh) this.accessToken = undefined;
    if (this.accessToken && this.accessToken.expiresAt > this.now() + TOKEN_REFRESH_MARGIN_MS) {
      return this.accessToken;
    }
    if (this.tokenRequest) return this.tokenRequest;

    const pending = this.fetchAccessToken();
    this.tokenRequest = pending;
    try {
      const token = await pending;
      this.accessToken = token;
      return token;
    } finally {
      if (this.tokenRequest === pending) this.tokenRequest = undefined;
    }
  }

  private async sendCompletion(accessToken: string, query: string, candidates: AssistantCandidate[]) {
    return this.request(CHAT_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({
        model: MODEL_ID,
        messages: [
          { role: "system", content: ASSISTANT_SYSTEM_PROMPT },
          { role: "user", content: JSON.stringify({ query, candidates }) },
        ],
        temperature: 0.0001,
        max_tokens: 900,
        stream: false,
      }),
    }, CHAT_TIMEOUT_MS);
  }

  async generateRecommendations(query: string, candidates: AssistantCandidate[]): Promise<unknown> {
    let token = await this.getAccessToken();
    let response = await this.sendCompletion(token.value, query, candidates);

    if (response.status === 401) {
      if (this.accessToken?.value === token.value) this.accessToken = undefined;
      token = await this.getAccessToken();
      response = await this.sendCompletion(token.value, query, candidates);
      if (response.status === 401) throw new GigaChatError("unauthorized");
    }

    if (response.status === 401 || response.status === 403) {
      throw new GigaChatError("unauthorized");
    }
    if (response.status === 429) {
      throw new GigaChatError("rate_limit", safeRetryAfter(response.headers.get("retry-after")));
    }
    if (!response.ok) throw new GigaChatError("unavailable");

    const raw = await readLimitedText(response, MAX_MODEL_RESPONSE_BYTES);

    let body: unknown;
    try {
      body = JSON.parse(raw) as unknown;
    } catch {
      throw new GigaChatError("invalid_response");
    }
    if (!isRecord(body) || !Array.isArray(body.choices) || !isRecord(body.choices[0])) {
      throw new GigaChatError("invalid_response");
    }
    const message = body.choices[0].message;
    if (!isRecord(message) || typeof message.content !== "string") {
      throw new GigaChatError("invalid_response");
    }

    try {
      return JSON.parse(message.content) as unknown;
    } catch {
      throw new GigaChatError("invalid_response");
    }
  }
}

let defaultClient: GigaChatClient | undefined;

export function generateGigaChatRecommendations(query: string, candidates: AssistantCandidate[]) {
  defaultClient ??= new GigaChatClient();
  return defaultClient.generateRecommendations(query, candidates);
}
