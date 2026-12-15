import { describe, expect, it } from "vitest";
import {
  ASSISTANT_SESSION_STORAGE_KEY,
  clearAssistantSession,
  readAssistantSession,
  writeAssistantSession,
} from "@/lib/assistant/session";

function makeStorage() {
  const entries = new Map<string, string>();
  return {
    getItem: (key: string) => entries.get(key) ?? null,
    setItem: (key: string, value: string) => { entries.set(key, value); },
    removeItem: (key: string) => { entries.delete(key); },
  };
}

describe("assistant session storage", () => {
  it("restores conversation, draft, cards and scroll for the same signed-in user", () => {
    const storage = makeStorage();
    writeAssistantSession(storage, {
      ownerId: "user-a",
      turns: [{ id: 1, query: "Хочу концерт", status: "done", message: "Нашёл концерт.", events: [{ id: "event-a", reason: "Подходит по музыке." }] }],
      draft: "А есть что-то спокойнее?",
      scrollTop: 318,
    });

    expect(readAssistantSession(storage, "user-a")).toEqual({
      ownerId: "user-a",
      turns: [{ id: 1, query: "Хочу концерт", status: "done", message: "Нашёл концерт.", events: [{ id: "event-a", reason: "Подходит по музыке." }] }],
      draft: "А есть что-то спокойнее?",
      scrollTop: 318,
    });
    expect(readAssistantSession(storage, "user-b")).toBeNull();
    expect(storage.getItem(ASSISTANT_SESSION_STORAGE_KEY)).toBeNull();
  });

  it("does not retry a request that was loading when navigation interrupted the page", () => {
    const storage = makeStorage();
    storage.setItem(ASSISTANT_SESSION_STORAGE_KEY, JSON.stringify({
      ownerId: "user-a",
      turns: [{ id: 2, query: "Хочу на выставку", status: "loading", message: "", events: [] }],
      draft: "",
      scrollTop: 0,
    }));

    expect(readAssistantSession(storage, "user-a")?.turns[0]).toMatchObject({
      status: "error",
      query: "Хочу на выставку",
      message: expect.stringContaining("Запрос прервался"),
      events: [],
    });
  });

  it("clears the current-session record on sign-out", () => {
    const storage = makeStorage();
    writeAssistantSession(storage, { ownerId: "user-a", turns: [], draft: "", scrollTop: 0 });
    clearAssistantSession(storage);
    expect(readAssistantSession(storage, "user-a")).toBeNull();
  });
});
