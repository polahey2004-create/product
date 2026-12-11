import type { Invitation } from "@/lib/demo-invitations";

function normalize(value: string) {
  return value.trim().toLocaleLowerCase("ru-RU");
}

export function searchInvitations(
  invitations: readonly Invitation[],
  query: string,
): Invitation[] {
  const normalizedQuery = normalize(query);

  if (!normalizedQuery) {
    return [...invitations];
  }

  return invitations.filter(
    (invitation) =>
      normalize(invitation.title).includes(normalizedQuery) ||
      normalize(invitation.category).includes(normalizedQuery),
  );
}
