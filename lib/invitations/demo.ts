export type InvitationDemoState = "loading" | "empty" | "error" | "success" | null;

const allowedStates = new Set(["loading", "empty", "error", "success"]);

export function getInvitationDemoState(value: string | string[] | undefined): InvitationDemoState {
  if (typeof value !== "string" || !allowedStates.has(value)) return null;
  return value as Exclude<InvitationDemoState, null>;
}
