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
      reason: "Совпадает по теме: «Йога».",
    });
  });

  it("rejects unknown IDs, duplicate IDs, unsupported evidence, and more than three results", () => {
    const candidates = prepareAssistantCandidates([makeRow()], "йога", NOW);
    expect(() => validateAssistantOutput(modelRecommendation("00000000-0000-4000-8000-000000000099"), candidates))
      .toThrow(AssistantOutputError);
    expect(() => validateAssistantOutput({ recommendations: [
      ...modelRecommendation().recommendations,
      ...modelRecommendation().recommendations,
    ] }, candidates)).toThrow(AssistantOutputError);
    expect(() => validateAssistantOutput({ recommendations: [{
      invitation_id: EVENT_ID,
      reason_type: "interest",
      evidence: [{ field: "title", text: "Мероприятия бесплатные" }],
    }] }, candidates)).toThrow(AssistantOutputError);
    expect(() => validateAssistantOutput({ recommendations: [{
      invitation_id: EVENT_ID,
      reason_type: "toString",
      evidence: [{ field: "title", text: "Йога" }],
    }] }, candidates)).toThrow(AssistantOutputError);
    expect(() => validateAssistantOutput({ recommendations: Array.from({ length: 4 }, () => ({
      invitation_id: EVENT_ID,
      reason_type: "interest",
      evidence: [{ field: "title", text: "Йога" }],
    })) }, candidates)).toThrow(AssistantOutputError);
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

  it("returns an honest no-match response for an empty structured result", async () => {
    const result = await buildAssistantResult("хочу серфинг", [makeRow()], async () => ({ recommendations: [] }), NOW);
    expect(result.status).toBe("no_matches");
    expect(result.recommendations).toEqual([]);
  });
});
