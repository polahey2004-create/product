import { describe, expect, it } from "vitest";
import { getAccountInvitationGroups } from "@/lib/invitations/account-view";
import type { Invitation } from "@/lib/invitations/types";

function invitation(
  id: string,
  eventAt: string,
  status: Invitation["status"] = "published",
): Invitation {
  return {
    id,
    title: `Встреча ${id}`,
    category: "Вымышленная категория",
    description: null,
    eventAt,
    dateTime: "Суббота · 18:00",
    dateLabel: "СБ, 19 ДЕК",
    location: "Вымышленное место",
    authorUsername: "radar_test_user",
    authorHandle: "@radar_test_user",
    authorAvatarUrl: null,
    participantCount: 0,
    maxParticipants: 2,
    status,
  };
}

describe("группировка мероприятий личного кабинета", () => {
  const now = Date.parse("2026-12-14T00:00:00.000Z");

  it("показывает предстоящие участия и приглашения организатора отдельно", () => {
    const ownUpcoming = invitation("own-upcoming", "2027-01-15T12:00:00.000Z");
    const ownDraft = invitation("own-draft", "2027-01-20T12:00:00.000Z", "draft");
    const joinedUpcoming = invitation("joined-upcoming", "2027-02-01T12:00:00.000Z");
    const groups = getAccountInvitationGroups(
      [ownUpcoming, ownDraft],
      [joinedUpcoming],
      now,
    );

    expect(groups.organizer.map(({ id }) => id)).toEqual(["own-upcoming", "own-draft"]);
    expect(groups.participating.map(({ id }) => id)).toEqual(["joined-upcoming"]);
    expect(groups.history).toEqual([]);
  });

  it("объединяет прошедшие участия и публикации без повторов и скрывает старые черновики", () => {
    const ownPast = { ...invitation("shared-past", "2026-10-10T12:00:00.000Z"), isMine: true };
    const joinedPast = invitation("joined-past", "2026-11-10T12:00:00.000Z");
    const oldDraft = invitation("old-draft", "2026-09-10T12:00:00.000Z", "draft");
    const groups = getAccountInvitationGroups(
      [ownPast, oldDraft],
      [ownPast, joinedPast],
      now,
    );

    expect(groups.history.map(({ id }) => id)).toEqual(["joined-past", "shared-past"]);
    expect(groups.organizer).toEqual([]);
    expect(groups.participating).toEqual([]);
  });
});
