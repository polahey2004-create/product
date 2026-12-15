import { describe, expect, it } from "vitest";
import { AssistantApiError, makeAssistantApiError, parseAssistantApiReply } from "@/lib/assistant/client-response";

describe("assistant client response", () => {
  it("accepts canonical recommendations and factual reasons", () => {
    expect(parseAssistantApiReply({
      status: "recommendations",
      message: "Нашёл подходящие мероприятия.",
      recommendations: [{ event: { invitation_id: "event-1" }, reason: "Подходит новичкам." }],
    })).toEqual({
      status: "recommendations",
      message: "Нашёл подходящие мероприятия.",
      recommendations: [{ event: { invitation_id: "event-1" }, reason: "Подходит новичкам." }],
    });
  });

  it("accepts empty results and clarifications without inventing cards", () => {
    expect(parseAssistantApiReply({ status: "clarification", message: "Уточните запрос.", recommendations: [] }).recommendations).toEqual([]);
  });

  it("rejects malformed, unsupported, or oversized responses", () => {
    for (const value of [null, {}, { status: "recommendations", message: "ok", recommendations: [null] },
      { status: "recommendations", message: "ok", recommendations: Array.from({ length: 4 }, () => ({ event: { invitation_id: "x" }, reason: "ok" })) }]) {
      expect(() => parseAssistantApiReply(value)).toThrow("Сервер вернул некорректный ответ.");
    }
  });

  it("maps public failure codes to safe, cause-specific guidance", () => {
    const cases = [
      ["rate_limited", "Достигнут лимит запросов."],
      ["assistant_timeout", "не ответил вовремя"],
      ["assistant_provider_unavailable", "Нейросеть временно недоступна"],
      ["model_output_invalid", "не удалось проверить"],
      ["event_feed_unavailable", "Не удалось получить актуальные мероприятия"],
    ] as const;

    for (const [code, expectedMessage] of cases) {
      const error = makeAssistantApiError({ error: code, message: "private server detail" }, null);
      expect(error).toBeInstanceOf(AssistantApiError);
      expect(error.code).toBe(code);
      expect(error.message).toContain(expectedMessage);
      expect(error.message).not.toContain("private server detail");
    }
  });

  it("uses Retry-After for rate limits and avoids guessing an unknown cause", () => {
    const limited = makeAssistantApiError({ error: "rate_limited" }, "7");
    expect(limited.retryAfterSeconds).toBe(7);
    expect(limited.message).toContain("через 7 сек.");

    const unknown = makeAssistantApiError({ error: "internal-secret", message: "stack trace" }, null);
    expect(unknown.code).toBe("unknown");
    expect(unknown.message).toBe("Не удалось получить ответ помощника. Попробуйте позже.");
  });
});
