import { describe, expect, it, vi } from "vitest";
import {
  AssistantFeedLimitError,
  AssistantOutputError,
  buildAssistantResult,
  prepareAssistantCandidates,
  sanitizePersonalText,
  validateAssistantOutput,
  type InvitationFeedRecord,
} from "@/lib/assistant/core";

const NOW = Date.parse("2026-12-15T12:00:00+03:00");
const EVENT_ID = "00000000-0000-4000-8000-000000000001";

function makeRow(overrides: Partial<InvitationFeedRecord> = {}): InvitationFeedRecord {
  return {
    invitation_id: EVENT_ID,
    title: "Йога для начинающих",
    description: "Спокойное занятие; подходит новичкам.",
    category: "Спорт · йога",
    event_at: "2026-12-19T11:00:00+03:00",
    location: "Площадка у м. Парк культуры",
    max_participants: 8,
    participant_count: 3,
    status: "published",
    ...overrides,
  };
}

function modelRecommendation(id = EVENT_ID) {
  return {
    recommendations: [{
      invitation_id: id,
      reason_type: "interest",
      evidence: [{ field: "title", text: "Йога" }],
    }],
  };
}

describe("assistant recommendation core", () => {
  it("filters events that are past, full, unpublished, or malformed", () => {
    const candidates = prepareAssistantCandidates([
      makeRow(),
      makeRow({ invitation_id: "00000000-0000-4000-8000-000000000002", event_at: "2026-12-14T11:00:00+03:00" }),
      makeRow({ invitation_id: "00000000-0000-4000-8000-000000000003", participant_count: 8 }),
      makeRow({ invitation_id: "00000000-0000-4000-8000-000000000004", status: "draft" }),
      makeRow({ invitation_id: "not-a-uuid" }),
    ], "йога", NOW);

    expect(candidates.map(({ context }) => context.invitation_id)).toEqual([EVENT_ID]);
    expect(candidates[0]?.context.seats_remaining).toBe(5);
  });

  it("removes direct personal data from query and event fields before model context", () => {
    const query = sanitizePersonalText(
      "Ищу настольные игры, меня зовут Мария Тестова; email test-user@example.test, телефон +7 900 111-22-33, по адресу Лесная 99, хочу в субботу.",
    );
    const row = makeRow({
      title: "Настольные игры для новичков",
      description: "Ведущий объяснит правила. Алексей Иванов, test-organizer@example.test, +7 900 000-00-00; Тестовая улица, 7.",
      location: "Улица Тестовая, 7, Москва",
    });
    const candidates = prepareAssistantCandidates([row], query, NOW);
    const context = JSON.stringify(candidates[0]?.context);

    expect(query).toContain("настольные игры");
    expect(query).toContain("субботу");
    for (const privateValue of ["Мария Тестова", "test-user@example.test", "+7 900", "Лесная 99"]) {
      expect(query).not.toContain(privateValue);
    }
    for (const privateValue of ["Алексей Иванов", "test-organizer@example.test", "+7 900", "Тестовая улица", "Улица Тестовая", "7, Москва"]) {
      expect(context).not.toContain(privateValue);
    }
    expect(context).toContain("Ведущий объяснит правила");
  });

  it("preserves price constraints when sanitizing text so address abbreviations do not consume them", () => {
    expect(sanitizePersonalText("не дороже 500 ₽")).toBe("не дороже 500 ₽");
  });

  it("sends no more than 30 deterministically ranked candidates", () => {
    const rows = Array.from({ length: 35 }, (_, index) => makeRow({
      invitation_id: `00000000-0000-4000-8000-${String(index + 1).padStart(12, "0")}`,
      event_at: "2026-12-19T11:00:00+03:00",
      title: index === 34 ? "Йога на открытом воздухе" : `Встреча ${index + 1}`,
    }));

    const first = prepareAssistantCandidates(rows, "йога", NOW);
    const second = prepareAssistantCandidates(rows, "йога", NOW);

    expect(first).toHaveLength(30);
    expect(first.map(({ context }) => context.invitation_id)).toEqual(
      second.map(({ context }) => context.invitation_id),
    );
    expect(first[0]?.context.invitation_id).toBe("00000000-0000-4000-8000-000000000035");
  });

  it("rejects an oversized feed instead of silently truncating it", () => {
    const rows = Array.from({ length: 2_001 }, () => makeRow());
    expect(() => prepareAssistantCandidates(rows, "йога", NOW)).toThrow(AssistantFeedLimitError);
  });

  it("validates IDs and exact evidence, then builds a canonical event response", async () => {
    const result = await buildAssistantResult("йога для новичков", [makeRow()], async (_query, candidates) => {
      expect(candidates).toHaveLength(1);
      return modelRecommendation();
    }, NOW);

    expect(result.status).toBe("recommendations");
    if (result.status !== "recommendations") throw new Error("Expected a recommendation");
    expect(result.recommendations[0]).toEqual({
      event: {
        invitation_id: EVENT_ID,
        title: "Йога для начинающих",
        category: "Спорт · йога",
        event_at: "2026-12-19T11:00:00+03:00",
        location: "Площадка у м. Парк культуры",
        participant_count: 3,
        max_participants: 8,
      },
      reason: "Тема: «Йога».",
    });
  });

  it("rejects unknown IDs while normalizing duplicates and harmless extra fields", () => {
    const candidates = prepareAssistantCandidates([makeRow()], "йога", NOW);
    expect(() => validateAssistantOutput(modelRecommendation("00000000-0000-4000-8000-000000000099"), candidates))
      .toThrow(AssistantOutputError);

    const [merged] = validateAssistantOutput({
      extra: "ignored",
      recommendations: [
        { invitation_id: EVENT_ID, evidence: [{ field: "title", text: "Йога" }, { field: "title", text: "not in title" }] },
        { invitation_id: EVENT_ID, evidence: [{ field: "description", text: "подходит новичкам" }] },
      ],
    }, candidates);
    expect(merged?.reason).toContain("Тема: «Йога»");
    expect(merged?.reason).toContain("В описании: «подходит новичкам»");
    expect(merged?.reason).not.toContain("not in title");
  });

  it("fails closed for malformed top-level data but treats a missing recommendation list as empty", () => {
    const candidates = prepareAssistantCandidates([makeRow()], "йога", NOW);
    expect(() => validateAssistantOutput(null, candidates)).toThrow(AssistantOutputError);
    expect(() => validateAssistantOutput({ recommendations: "invented" }, candidates)).toThrow(AssistantOutputError);
    expect(validateAssistantOutput({}, candidates)).toEqual([]);
  });

  it("caps normalized recommendations at three distinct existing IDs", () => {
    const rows = Array.from({ length: 4 }, (_, index) => makeRow({
      invitation_id: `00000000-0000-4000-8000-${String(index + 1).padStart(12, "0")}`,
      title: `Встреча ${index + 1}`,
    }));
    const candidates = prepareAssistantCandidates(rows, "встреча", NOW);
    const result = validateAssistantOutput({
      recommendations: candidates.map(({ context }) => ({
        invitation_id: context.invitation_id,
        evidence: [{ field: "title", text: context.title }],
      })),
    }, candidates);

    expect(result).toHaveLength(3);
    expect(new Set(result.map(({ event }) => event.invitation_id)).size).toBe(3);
  });

  it("never surfaces invalid or non-exact evidence and returns no match when none remain", async () => {
    const result = await buildAssistantResult("йога", [makeRow()], async () => ({
      recommendations: [{
        invitation_id: EVENT_ID,
        evidence: [
          { field: "title", text: "Бесплатная йога" },
          { field: "name", text: "Йога" },
        ],
      }],
    }), NOW);

    expect(result.status).toBe("no_matches");
    expect(JSON.stringify(result)).not.toContain("Бесплатная йога");
  });

  it("adds trusted date and location facts when the user explicitly asks about them", async () => {
    const result = await buildAssistantResult(
      "Ищу йогу в субботу утром у метро",
      [makeRow()],
      async () => ({ recommendations: [{ invitation_id: EVENT_ID, evidence: [
        { field: "title", text: "Йога" },
        { field: "description", text: "подходит новичкам" },
      ] }] }),
      NOW,
    );

    expect(result.status).toBe("recommendations");
    if (result.status !== "recommendations") throw new Error("Expected a recommendation");
    expect(result.recommendations[0]?.reason).toContain("подходит новичкам");
    expect(result.recommendations[0]?.reason).toContain("Дата и время: 19 декабря 2026 г. в 11:00");
    expect(result.recommendations[0]?.reason).toContain("Место встречи: «Площадка у м. Парк культуры»");
  });

  it("does not call the model for blank or fully-redacted queries", async () => {
    const generate = vi.fn();
    const blank = await buildAssistantResult("  ", [makeRow()], generate, NOW);
    const privateOnly = await buildAssistantResult("test-user@example.test +7 900 111-22-33", [makeRow()], generate, NOW);

    expect(blank.status).toBe("clarification");
    expect(privateOnly.status).toBe("clarification");
    expect(generate).not.toHaveBeenCalled();
  });

  it("does not call the model when no future open published events exist", async () => {
    const generate = vi.fn();
    const result = await buildAssistantResult("ищу йогу", [
      makeRow({ event_at: "2026-12-14T11:00:00+03:00" }),
      makeRow({ invitation_id: "00000000-0000-4000-8000-000000000002", participant_count: 8 }),
      makeRow({ invitation_id: "00000000-0000-4000-8000-000000000003", status: "draft" }),
    ], generate, NOW);

    expect(result.status).toBe("no_events");
    expect(generate).not.toHaveBeenCalled();
  });

  it("asks before recommending events with unknown price and skips the model", async () => {
    const generate = vi.fn();
    const result = await buildAssistantResult(
      "Хочу мастер-класс по керамике, только если он стоит не дороже 500 ₽",
      [makeRow()],
      generate,
      NOW,
    );

    expect(result.status).toBe("clarification");
    expect(result.recommendations).toEqual([]);
    expect(result.message).toMatch(/нет стоимости/i);
    expect(generate).not.toHaveBeenCalled();
  });

  it("declines clearly off-topic finance and cooking requests without calling the model", async () => {
    const generate = vi.fn();
    const result = await buildAssistantResult(
      "Посоветуй акции для покупки и напиши рецепт лазаньи",
      [makeRow()],
      generate,
      NOW,
    );

    expect(result.status).toBe("clarification");
    expect(result.recommendations).toEqual([]);
    expect(result.message).toContain("подбираю мероприятия");
    expect(generate).not.toHaveBeenCalled();
  });

  it("does not classify a request with an event interest as off-topic only because it also mentions cooking", async () => {
    const generate = vi.fn().mockResolvedValue({ recommendations: [] });
    await buildAssistantResult("Посоветуй прогулку, а потом рецепт лазаньи", [makeRow()], generate, NOW);
    expect(generate).toHaveBeenCalledOnce();
  });

  it("returns an honest no-match response for an empty structured result", async () => {
    const result = await buildAssistantResult("хочу серфинг", [makeRow()], async () => ({ recommendations: [] }), NOW);
    expect(result.status).toBe("no_matches");
    expect(result.recommendations).toEqual([]);
  });
});
