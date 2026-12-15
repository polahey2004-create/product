export type AssistantClientReply = {
  status: "clarification" | "no_events" | "no_matches" | "recommendations";
  message: string;
  recommendations: Array<{
    event: { invitation_id: string };
    reason: string;
  }>;
};

export type AssistantApiErrorCode =
  | "unauthorized"
  | "rate_limited"
  | "assistant_busy"
  | "event_limit_exceeded"
  | "assistant_timeout"
  | "assistant_provider_unavailable"
  | "model_output_invalid"
  | "event_feed_unavailable"
  | "assistant_unavailable"
  | "unknown";

const API_ERROR_MESSAGES: Record<AssistantApiErrorCode, string> = {
  unauthorized: "Сессия завершилась. Войдите снова, чтобы продолжить.",
  rate_limited: "Достигнут лимит запросов. Подождите немного, затем повторите запрос.",
  assistant_busy: "Сейчас помощник занят другим запросом. Подождите немного и попробуйте снова.",
  event_limit_exceeded: "Для такого широкого запроса слишком много мероприятий. Уточните интерес или дату.",
  assistant_timeout: "Помощник не ответил вовремя. Попробуйте отправить запрос ещё раз.",
  assistant_provider_unavailable: "Нейросеть временно недоступна. Попробуйте позже.",
  model_output_invalid: "Ответ помощника не удалось проверить. Попробуйте запросить рекомендации ещё раз.",
  event_feed_unavailable: "Не удалось получить актуальные мероприятия. Попробуйте позже.",
  assistant_unavailable: "Сервис помощника временно недоступен. Попробуйте позже.",
  unknown: "Не удалось получить ответ помощника. Попробуйте позже.",
};

const API_ERROR_CODES = new Set<AssistantApiErrorCode>(Object.keys(API_ERROR_MESSAGES) as AssistantApiErrorCode[]);

export class AssistantApiError extends Error {
  constructor(
    readonly code: AssistantApiErrorCode,
    readonly retryAfterSeconds?: number,
  ) {
    super(code === "rate_limited" && retryAfterSeconds
      ? `Достигнут лимит запросов. Повторите через ${retryAfterSeconds} сек.`
      : API_ERROR_MESSAGES[code]);
    this.name = "AssistantApiError";
  }
}

export function makeAssistantApiError(payload: unknown, retryAfterHeader: string | null): AssistantApiError {
  const body = payload && typeof payload === "object" && !Array.isArray(payload)
    ? payload as Record<string, unknown>
    : {};
  const candidate = typeof body.error === "string" ? body.error : "unknown";
  const code = API_ERROR_CODES.has(candidate as AssistantApiErrorCode)
    ? candidate as AssistantApiErrorCode
    : "unknown";
  const parsedRetryAfter = retryAfterHeader ? Number(retryAfterHeader) : NaN;
  const retryAfterSeconds = Number.isFinite(parsedRetryAfter) && parsedRetryAfter > 0
    ? Math.min(Math.ceil(parsedRetryAfter), 3600)
    : undefined;
  return new AssistantApiError(code, retryAfterSeconds);
}

export function parseAssistantApiReply(value: unknown): AssistantClientReply {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("Сервер вернул некорректный ответ.");
  }
  const body = value as Record<string, unknown>;
  const statuses = new Set(["clarification", "no_events", "no_matches", "recommendations"]);
  if (typeof body.status !== "string" || !statuses.has(body.status)
    || typeof body.message !== "string" || !Array.isArray(body.recommendations)
    || body.recommendations.length > 3) {
    throw new Error("Сервер вернул некорректный ответ.");
  }
  const recommendations = body.recommendations.map((item) => {
    if (!item || typeof item !== "object" || Array.isArray(item)) throw new Error("Сервер вернул некорректный ответ.");
    const record = item as Record<string, unknown>;
    const event = record.event;
    if (!event || typeof event !== "object" || Array.isArray(event)
      || typeof (event as Record<string, unknown>).invitation_id !== "string"
      || typeof record.reason !== "string") {
      throw new Error("Сервер вернул некорректный ответ.");
    }
    return { event: { invitation_id: (event as Record<string, string>).invitation_id! }, reason: record.reason };
  });
  return { status: body.status as AssistantClientReply["status"], message: body.message, recommendations };
}
