import type { Invitation } from "./types";

export interface AccountInvitationGroups {
  participating: Invitation[];
  organizer: Invitation[];
  history: Invitation[];
}

export function getAccountInvitationGroups(
  owned: Invitation[],
  participating: Invitation[],
  now = Date.now(),
): AccountInvitationGroups {
  const isUpcoming = (invitation: Invitation) => Date.parse(invitation.eventAt) >= now;
  const isPast = (invitation: Invitation) => Date.parse(invitation.eventAt) < now;
  const historyById = new Map<string, Invitation>();

  for (const invitation of owned) {
    if (invitation.status === "published" && isPast(invitation)) {
      historyById.set(invitation.id, invitation);
    }
  }
  for (const invitation of participating) {
    if (isPast(invitation)) historyById.set(invitation.id, invitation);
  }

  return {
    participating: participating.filter(isUpcoming),
    organizer: owned.filter(isUpcoming),
    history: [...historyById.values()].sort(
      (left, right) => Date.parse(right.eventAt) - Date.parse(left.eventAt),
    ),
  };
}
