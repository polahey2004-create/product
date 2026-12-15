export const ASSISTANT_SESSION_STORAGE_KEY = "radar-assistant-session-v1";
export const MAX_STORED_ASSISTANT_TURNS = 30;
const MAX_STORED_QUERY_CHARACTERS = 500;
const MAX_STORED_MESSAGE_CHARACTERS = 700;

export type StoredAssistantTurn = {
  id: number;
  query: string;
  status: "done" | "error";
  message: string;
  errorCode?: string;
  events: Array<{ id: string; reason: string }>;
};

export type AssistantSessionSnapshot = {
  ownerId: string;
  turns: StoredAssistantTurn[];
  draft: string;
  scrollTop: number;
};

type StorageLike = Pick<Storage, "getItem" | "setItem" | "removeItem">;

function boundedText(value: unknown, maximum: number) {
  return typeof value === "string" ? Array.from(value).slice(0, maximum).join("") : "";
}

function parseTurn(value: unknown): StoredAssistantTurn | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const record = value as Record<string, unknown>;
  if (!Number.isSafeInteger(record.id) || typeof record.query !== "string") return null;
  const events = Array.isArray(record.events)
    ? record.events.slice(0, 3).flatMap((entry) => {
        if (!entry || typeof entry !== "object" || Array.isArray(entry)) return [];
        const event = entry as Record<string, unknown>;
        if (typeof event.id !== "string" || typeof event.reason !== "string") return [];
        return [{ id: event.id.slice(0, 80), reason: boundedText(event.reason, 700) }];
      })
    : [];
  const wasInterrupted = record.status === "loading";
  const status = record.status === "done" ? "done" : "error";
  const message = wasInterrupted
    ? "Запрос прервался до получения ответа. Отправь его ещё раз, если он ещё актуален."
    : boundedText(record.message, MAX_STORED_MESSAGE_CHARACTERS);

  return {
    id: record.id as number,
    query: boundedText(record.query, MAX_STORED_QUERY_CHARACTERS),
    status,
    message,
    errorCode: typeof record.errorCode === "string" ? record.errorCode.slice(0, 40) : undefined,
    events: status === "done" ? events : [],
  };
}

export function readAssistantSession(storage: StorageLike, ownerId: string): AssistantSessionSnapshot | null {
  try {
    const raw = storage.getItem(ASSISTANT_SESSION_STORAGE_KEY);
    if (!raw) return null;
    const value = JSON.parse(raw) as unknown;
    if (!value || typeof value !== "object" || Array.isArray(value)) {
      storage.removeItem(ASSISTANT_SESSION_STORAGE_KEY);
      return null;
    }
    const record = value as Record<string, unknown>;
    if (record.ownerId !== ownerId || !Array.isArray(record.turns)) {
      storage.removeItem(ASSISTANT_SESSION_STORAGE_KEY);
      return null;
    }
    const turns = record.turns.slice(-MAX_STORED_ASSISTANT_TURNS).flatMap((turn) => {
      const parsed = parseTurn(turn);
      return parsed ? [parsed] : [];
    });
    return {
      ownerId,
      turns,
      draft: boundedText(record.draft, MAX_STORED_QUERY_CHARACTERS),
      scrollTop: typeof record.scrollTop === "number" && Number.isFinite(record.scrollTop)
        ? Math.max(0, record.scrollTop)
        : 0,
    };
  } catch {
    storage.removeItem(ASSISTANT_SESSION_STORAGE_KEY);
    return null;
  }
}

export function writeAssistantSession(storage: StorageLike, snapshot: AssistantSessionSnapshot) {
  try {
    storage.setItem(ASSISTANT_SESSION_STORAGE_KEY, JSON.stringify({
      ...snapshot,
      turns: snapshot.turns.slice(-MAX_STORED_ASSISTANT_TURNS),
      draft: boundedText(snapshot.draft, MAX_STORED_QUERY_CHARACTERS),
      scrollTop: Math.max(0, Math.floor(snapshot.scrollTop)),
    }));
  } catch {
    // Storage can be disabled or full; conversation use should still continue.
  }
}

export function clearAssistantSession(storage: StorageLike) {
  try {
    storage.removeItem(ASSISTANT_SESSION_STORAGE_KEY);
  } catch {
    // Ignore storage access failures during sign-out.
  }
}
