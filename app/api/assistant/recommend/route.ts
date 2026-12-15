import { createHash } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import {
  AssistantFeedLimitError,
  AssistantOutputError,
  MAX_ASSISTANT_EXCLUDED_EVENT_IDS,
  MAX_ASSISTANT_HISTORY_CHARACTERS,
  MAX_ASSISTANT_HISTORY_MESSAGES,
  MAX_ASSISTANT_QUERY_CHARACTERS,
  buildAssistantResult,
  sanitizeAssistantHistory,
  sanitizePersonalText,
} from "@/lib/assistant/core";
import { generateGigaChatRecommendations, GigaChatError } from "@/lib/assistant/gigachat";
import {
  AssistantBusyError,
  AssistantRateLimitError,
  consumeAssistantRequest,
  runSingleFlight,
} from "@/lib/assistant/request-guard";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_BODY_BYTES = 8_192;
const NO_STORE = { "Cache-Control": "no-store", Vary: "Authorization" };

class InvitationFeedError extends Error {
  constructor() {
    super("Invitation feed unavailable");
    this.name = "InvitationFeedError";
  }
}

function jsonError(error: string, message: string, status: number, headers: HeadersInit = {}) {
  return Response.json({ error, message }, {
    status,
    headers: { ...NO_STORE, ...headers },
  });
}

async function readBoundedBody(request: Request) {
  const declaredLength = Number(request.headers.get("content-length"));
  if (Number.isFinite(declaredLength) && declaredLength > MAX_BODY_BYTES) return null;
  if (!request.body) return null;

  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let length = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      length += value.byteLength;
      if (length > MAX_BODY_BYTES) {
        await reader.cancel();
        return null;
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }

  const body = new Uint8Array(length);
  let offset = 0;
  for (const chunk of chunks) {
    body.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder("utf-8", { fatal: true }).decode(body);
}

function bearerToken(request: Request) {
  const header = request.headers.get("authorization");
  if (!header || header.length > 8_192) return null;
  const match = /^Bearer\s+([^\s]+)$/i.exec(header);
  if (!match || match[1]!.length > 4_096) return null;
  return match[1]!;
}

function isRequestBody(value: unknown): value is { query: string; history?: unknown; exclude_ids?: unknown } {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const record = value as Record<string, unknown>;
  const keys = Object.keys(record).sort();
  return typeof record.query === "string"
    && keys.every((key) => key === "query" || key === "history" || key === "exclude_ids")
    && keys.includes("query");
}

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function safeStage(stage: string) {
  console.error("[assistant.recommend] request failed", { stage });
}

function errorResponse(error: unknown) {
  if (error instanceof AssistantRateLimitError) {
    return jsonError("rate_limited", "Слишком много запросов. Попробуйте позже.", 429, {
      "Retry-After": String(error.retryAfterSeconds),
    });
  }
  if (error instanceof AssistantBusyError) {
    return jsonError("assistant_busy", "Помощник занят. Попробуйте ещё раз позже.", 503, {
      "Retry-After": "2",
    });
  }
  if (error instanceof AssistantFeedLimitError) {
    return jsonError("event_limit_exceeded", "Слишком много мероприятий для подбора. Уточните запрос.", 413);
  }
  if (error instanceof AssistantOutputError) {
    safeStage("model_output_validation");
    return jsonError("model_output_invalid", "Не удалось проверить ответ помощника. Попробуйте ещё раз.", 502);
  }
  if (error instanceof InvitationFeedError) {
    safeStage("invitation_feed");
    return jsonError("event_feed_unavailable", "Не удалось получить актуальные мероприятия. Попробуйте позже.", 503);
  }
  if (error instanceof GigaChatError) {
    safeStage(`provider_${error.failure}`);
    if (error.failure === "invalid_response") {
      return jsonError("model_output_invalid", "Не удалось проверить ответ помощника. Попробуйте ещё раз.", 502);
    }
    if (error.failure === "timeout") {
      return jsonError("assistant_timeout", "Помощник не ответил вовремя. Попробуйте ещё раз.", 504);
    }
    const retryAfter = error.retryAfterSeconds ?? 5;
    return jsonError("assistant_provider_unavailable", "Нейросеть временно недоступна. Попробуйте позже.", 503, {
      "Retry-After": String(retryAfter),
    });
  }
  safeStage("unexpected");
  return jsonError("assistant_unavailable", "Не удалось подготовить рекомендации. Попробуйте позже.", 503);
}

export async function POST(request: Request) {
  if (!request.headers.get("content-type")?.toLowerCase().includes("application/json")) {
    return jsonError("invalid_request", "Ожидается JSON-запрос.", 400);
  }

  const accessToken = bearerToken(request);
  if (!accessToken) return jsonError("unauthorized", "Войдите в приложение, чтобы воспользоваться помощником.", 401);

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!supabaseUrl || !publishableKey) {
    safeStage("supabase_configuration");
    return jsonError("assistant_unavailable", "Помощник временно недоступен.", 503);
  }

  let supabase: ReturnType<typeof createClient>;
  let userId: string;
  try {
    supabase = createClient(supabaseUrl, publishableKey, {
      auth: {
        autoRefreshToken: false,
        detectSessionInUrl: false,
        persistSession: false,
      },
    });
    const { data, error } = await supabase.auth.getUser(accessToken);
    if (error) {
      const status = (error as { status?: unknown }).status;
      if (status === 401 || status === 403) {
        return jsonError("unauthorized", "Войдите в приложение, чтобы воспользоваться помощником.", 401);
      }
      safeStage("supabase_auth");
      return jsonError("assistant_unavailable", "Не удалось проверить вход. Попробуйте позже.", 503);
    }
    if (!data.user?.id) return jsonError("unauthorized", "Войдите в приложение, чтобы воспользоваться помощником.", 401);
    userId = data.user.id;
  } catch {
    safeStage("supabase_auth");
    return jsonError("assistant_unavailable", "Не удалось проверить вход. Попробуйте позже.", 503);
  }

  let rawBody: string | null;
  try {
    rawBody = await readBoundedBody(request);
  } catch {
    return jsonError("invalid_request", "Не удалось прочитать запрос.", 400);
  }
  if (rawBody === null) return jsonError("request_too_large", "Запрос превышает допустимый размер.", 413);

  let parsedBody: unknown;
  try {
    parsedBody = JSON.parse(rawBody) as unknown;
  } catch {
    return jsonError("invalid_request", "Проверьте формат запроса.", 400);
  }
  if (!isRequestBody(parsedBody)) return jsonError("invalid_request", "Укажите текст запроса.", 400);
  if (Array.from(parsedBody.query).length > MAX_ASSISTANT_QUERY_CHARACTERS) {
    return jsonError("request_too_large", "Запрос должен быть не длиннее 500 символов.", 413);
  }

  const safeQuery = sanitizePersonalText(parsedBody.query, MAX_ASSISTANT_QUERY_CHARACTERS);
  let safeHistory;
  try {
    safeHistory = sanitizeAssistantHistory("history" in parsedBody ? parsedBody.history : []);
    if (safeHistory.length > MAX_ASSISTANT_HISTORY_MESSAGES
      || safeHistory.reduce((total, turn) => total + Array.from(turn.content).length, 0) > MAX_ASSISTANT_HISTORY_CHARACTERS) {
      return jsonError("invalid_request", "История диалога превышает допустимый размер.", 400);
    }
  } catch {
    return jsonError("invalid_request", "Проверь формат истории диалога.", 400);
  }
  const rawExcludedIds = "exclude_ids" in parsedBody ? parsedBody.exclude_ids : [];
  if (!Array.isArray(rawExcludedIds) || rawExcludedIds.length > MAX_ASSISTANT_EXCLUDED_EVENT_IDS
    || rawExcludedIds.some((id) => typeof id !== "string" || !UUID_PATTERN.test(id))) {
    return jsonError("invalid_request", "Список ранее показанных мероприятий некорректен.", 400);
  }
  const excludedIds = [...new Set(rawExcludedIds as string[])];
  const requestHash = createHash("sha256")
    .update(JSON.stringify({ query: safeQuery.toLocaleLowerCase("ru-RU"), history: safeHistory, excludedIds }))
    .digest("hex");
  const requestKey = `${userId}:${requestHash}`;

  try {
    const result = await runSingleFlight(requestKey, async () => {
      const rate = consumeAssistantRequest(userId);
      if (!rate.allowed) throw new AssistantRateLimitError(rate.retryAfterSeconds);

      if (!safeQuery) {
        return buildAssistantResult(parsedBody.query, [], generateGigaChatRecommendations);
      }

      const { data, error } = await supabase.rpc("get_invitation_feed");
      if (error || !Array.isArray(data)) throw new InvitationFeedError();

      return buildAssistantResult(parsedBody.query, data, generateGigaChatRecommendations, Date.now(), safeHistory, {
        excludedEventIds: excludedIds,
      });
    });
    return Response.json(result, { headers: NO_STORE });
  } catch (error) {
    return errorResponse(error);
  }
}
