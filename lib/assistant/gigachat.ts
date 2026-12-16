import { randomUUID } from "node:crypto";
import { request as httpsRequest, Agent } from "node:https";
import type { IncomingMessage } from "node:http";
import { Readable } from "node:stream";
import { GIGACHAT_TRUSTED_ROOT_CA } from "./gigachat-ca.ts";
import { ASSISTANT_SYSTEM_PROMPT } from "./prompt.ts";
import type { AssistantCandidate, AssistantConversationMessage } from "@/lib/assistant/core";

const AUTH_URL = "https://ngw.devices.sberbank.ru:9443/api/v2/oauth";
const CHAT_URL = "https://api.giga.chat/v1/chat/completions";
const MODELS_URL = "https://api.giga.chat/v1/models";
export const GIGACHAT_MODEL_ID = "GigaChat-2";
export const GIGACHAT_MODEL_SETTINGS = Object.freeze({
  temperature: 0.0001,
  max_tokens: 900,
  stream: false,
});
const SCOPE = "GIGACHAT_API_PERS";
const TOKEN_TIMEOUT_MS = 8_000;
const CHAT_TIMEOUT_MS = 20_000;
const TOKEN_REFRESH_MARGIN_MS = 45_000;
const MAX_TOKEN_RESPONSE_BYTES = 8_000;
export const GIGACHAT_MAX_MODEL_RESPONSE_BYTES = 24_000;

export type GigaChatFailure = "configuration" | "timeout" | "rate_limit" | "unauthorized" | "unavailable" | "invalid_response";

export type GigaChatFetcher = (input: string | URL, init?: RequestInit) => Promise<Response>;

export class GigaChatError extends Error {
  readonly failure: GigaChatFailure;
  readonly retryAfterSeconds?: number;
  readonly transportCode?: string;
  readonly upstreamStatus?: number;

  constructor(
    failure: GigaChatFailure,
    retryAfterSeconds?: number,
    transportCode?: string,
    upstreamStatus?: number,
  ) {
    super("GigaChat request failed");
    this.name = "GigaChatError";
    this.failure = failure;
    this.retryAfterSeconds = retryAfterSeconds;
    this.transportCode = transportCode;
    this.upstreamStatus = upstreamStatus;
  }
}

type CachedAccessToken = { value: string; expiresAt: number };

type GigaChatClientOptions = {
  fetcher?: GigaChatFetcher;
  getAuthorizationKey?: () => string | undefined;
  now?: () => number;
  requestId?: () => string;
};

const ALLOWED_ENDPOINTS = new Set([AUTH_URL, MODELS_URL, CHAT_URL]);

function safeTransportCode(error: unknown) {
  if (!error || typeof error !== "object" || !("code" in error)) return undefined;
  const code = error.code;
  return typeof code === "string" && /^(?:E[A-Z0-9_]+|ERR_[A-Z0-9_]+)$/.test(code)
    ? code
    : undefined;
}

function nodeHeaders(headers: HeadersInit | undefined) {
  return Object.fromEntries(new Headers(headers).entries());
}

function responseHeaders(message: IncomingMessage) {
  const headers = new Headers();
  for (const [name, value] of Object.entries(message.headers)) {
    if (value === undefined) continue;
    headers.set(name, Array.isArray(value) ? value.join(", ") : value);
  }
  return headers;
}

async function bodyBuffer(body: BodyInit | null | undefined) {
  if (body === null || body === undefined) return undefined;
  if (typeof body === "string") return Buffer.from(body);
  if (body instanceof URLSearchParams) return Buffer.from(body.toString());
  if (body instanceof ArrayBuffer) return Buffer.from(body);
  if (ArrayBuffer.isView(body)) {
    return Buffer.from(body.buffer, body.byteOffset, body.byteLength);
  }
  if (body instanceof Blob) return Buffer.from(await body.arrayBuffer());
  throw new TypeError("Unsupported GigaChat request body");
}

/**
 * Creates a fetch-compatible transport that trusts the Russian root CA only
 * for the three exact GigaChat API endpoints. Node keeps its normal hostname
 * verification and TLS certificate validation for each connection.
 */
export function createGigaChatFetcher(requestImpl: typeof httpsRequest = httpsRequest): GigaChatFetcher {
  const agent = new Agent({
    ca: GIGACHAT_TRUSTED_ROOT_CA,
    keepAlive: true,
    maxSockets: 1,
  });

  return async (input, init = {}) => {
    const url = new URL(input);
    if (!ALLOWED_ENDPOINTS.has(url.href)) {
      throw new TypeError("Unsupported GigaChat endpoint");
    }

    const body = await bodyBuffer(init.body);
    return new Promise<Response>((resolve, reject) => {
      const request = requestImpl(url, {
        agent,
        method: init.method ?? "GET",
        headers: nodeHeaders(init.headers),
        signal: init.signal ?? undefined,
        servername: url.hostname,
        rejectUnauthorized: true,
      }, (incoming) => {
        const status = incoming.statusCode ?? 502;
        const stream = status === 204 || status === 304
          ? null
          : Readable.toWeb(incoming) as ReadableStream<Uint8Array>;
        resolve(new Response(stream, {
          status,
          statusText: incoming.statusMessage,
          headers: responseHeaders(incoming),
        }));
      });
      request.once("error", reject);
      request.end(body);
    });
  };
}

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

function repairSingleObjectCloser(raw: string) {
  const expectedClosers: string[] = [];
  let started = false;
  let complete = false;
  let inString = false;
  let escaped = false;
  let repairIndex: number | null = null;

  for (let index = 0; index < raw.length; index += 1) {
    const character = raw[index]!;
    if (!started) {
      if (/\s/u.test(character)) continue;
      if (character !== "{") return null;
      started = true;
      expectedClosers.push("}");
      continue;
    }
    if (complete) {
      if (/\s/u.test(character)) continue;
      return null;
    }
    if (inString) {
      if (escaped) escaped = false;
      else if (character === "\\") escaped = true;
      else if (character === '"') inString = false;
      continue;
    }
    if (character === '"') {
      inString = true;
      continue;
    }
    if (character === "{") {
      expectedClosers.push("}");
      continue;
    }
    if (character === "[") {
      expectedClosers.push("]");
      continue;
    }
    if (character !== "}" && character !== "]" && character !== ")") continue;

    const expected = expectedClosers.at(-1);
    if (character === ")" && expected === "}" && repairIndex === null) {
      repairIndex = index;
      expectedClosers.pop();
    } else if (character === expected) {
      expectedClosers.pop();
    } else {
      return null;
    }
    if (expectedClosers.length === 0) complete = true;
  }

  if (!started || !complete || inString || escaped || repairIndex === null) return null;
  return `${raw.slice(0, repairIndex)}}${raw.slice(repairIndex + 1)}`;
}

function parseModelContent(raw: string) {
  try {
    return JSON.parse(raw) as unknown;
  } catch {
    const repaired = repairSingleObjectCloser(raw);
    if (repaired === null) throw new GigaChatError("invalid_response");
    try {
      return JSON.parse(repaired) as unknown;
    } catch {
      throw new GigaChatError("invalid_response");
    }
  }
}

export class GigaChatClient {
  private readonly fetcher: GigaChatFetcher;
  private readonly getAuthorizationKey: () => string | undefined;
  private readonly now: () => number;
  private readonly requestId: () => string;
  private accessToken: CachedAccessToken | undefined;
  private tokenRequest: Promise<CachedAccessToken> | undefined;

  constructor(options: GigaChatClientOptions = {}) {
    this.fetcher = options.fetcher ?? createGigaChatFetcher();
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
      throw new GigaChatError(
        isTimeout(error) ? "timeout" : "unavailable",
        undefined,
        safeTransportCode(error),
      );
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
      throw new GigaChatError("unauthorized", undefined, undefined, response.status);
    }
    if (response.status === 429) {
      throw new GigaChatError("rate_limit", safeRetryAfter(response.headers.get("retry-after")), undefined, 429);
    }
    if (!response.ok) throw new GigaChatError("unavailable", undefined, undefined, response.status);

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

  private async sendCompletion(accessToken: string, query: string, candidates: AssistantCandidate[], history: AssistantConversationMessage[]) {
    return this.request(CHAT_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({
        model: GIGACHAT_MODEL_ID,
        ...GIGACHAT_MODEL_SETTINGS,
        messages: [
          { role: "system", content: ASSISTANT_SYSTEM_PROMPT },
          { role: "user", content: JSON.stringify({ query, conversation_history: history, candidates }) },
        ],
      }),
    }, CHAT_TIMEOUT_MS);
  }

  private async sendModelList(accessToken: string) {
    return this.request(MODELS_URL, {
      method: "GET",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        Accept: "application/json",
      },
    }, TOKEN_TIMEOUT_MS);
  }

  /** Checks OAuth and model availability without sending a generation request. */
  async checkModelAvailability(): Promise<{ modelId: string; available: boolean }> {
    let token = await this.getAccessToken();
    let response = await this.sendModelList(token.value);

    if (response.status === 401) {
      if (this.accessToken?.value === token.value) this.accessToken = undefined;
      token = await this.getAccessToken();
      response = await this.sendModelList(token.value);
      if (response.status === 401) throw new GigaChatError("unauthorized", undefined, undefined, 401);
    }

    if (response.status === 401 || response.status === 403) {
      throw new GigaChatError("unauthorized", undefined, undefined, response.status);
    }
    if (response.status === 429) {
      throw new GigaChatError("rate_limit", safeRetryAfter(response.headers.get("retry-after")), undefined, 429);
    }
    if (!response.ok) throw new GigaChatError("unavailable", undefined, undefined, response.status);

    const body = await parseJson(response);
    if (!isRecord(body) || !Array.isArray(body.data)) {
      throw new GigaChatError("invalid_response");
    }
    const available = body.data.some((model) => isRecord(model) && model.id === GIGACHAT_MODEL_ID);
    return { modelId: GIGACHAT_MODEL_ID, available };
  }

  async generateRecommendations(query: string, candidates: AssistantCandidate[], history: AssistantConversationMessage[] = []): Promise<unknown> {
    let token = await this.getAccessToken();
    let response = await this.sendCompletion(token.value, query, candidates, history);

    if (response.status === 401) {
      if (this.accessToken?.value === token.value) this.accessToken = undefined;
      token = await this.getAccessToken();
      response = await this.sendCompletion(token.value, query, candidates, history);
      if (response.status === 401) throw new GigaChatError("unauthorized", undefined, undefined, 401);
    }

    if (response.status === 401 || response.status === 403) {
      throw new GigaChatError("unauthorized", undefined, undefined, response.status);
    }
    if (response.status === 429) {
      throw new GigaChatError("rate_limit", safeRetryAfter(response.headers.get("retry-after")), undefined, 429);
    }
    if (!response.ok) throw new GigaChatError("unavailable", undefined, undefined, response.status);

    const raw = await readLimitedText(response, GIGACHAT_MAX_MODEL_RESPONSE_BYTES);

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

    return parseModelContent(message.content);
  }
}

let defaultClient: GigaChatClient | undefined;

export function generateGigaChatRecommendations(query: string, candidates: AssistantCandidate[], history: AssistantConversationMessage[] = []) {
  defaultClient ??= new GigaChatClient();
  return defaultClient.generateRecommendations(query, candidates, history);
}
