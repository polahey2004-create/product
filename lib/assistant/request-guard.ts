const RATE_WINDOW_MS = 60_000;
const MAX_REQUESTS_PER_USER = 5;
const MAX_TRACKED_USERS = 10_000;
// Personal GigaChat API projects currently have a single generation stream.
const MAX_CONCURRENT_REQUESTS = 1;

type AttemptWindow = { startedAt: number; count: number };
const attempts = new Map<string, AttemptWindow>();
const inFlight = new Map<string, Promise<unknown>>();

export class AssistantRateLimitError extends Error {
  constructor(readonly retryAfterSeconds: number) {
    super("Assistant request rate limit exceeded");
    this.name = "AssistantRateLimitError";
  }
}

export class AssistantBusyError extends Error {
  constructor() {
    super("Assistant is busy");
    this.name = "AssistantBusyError";
  }
}

export function consumeAssistantRequest(userId: string, now = Date.now()) {
  if (attempts.size >= MAX_TRACKED_USERS && !attempts.has(userId)) {
    for (const [trackedId, window] of attempts) {
      if (now - window.startedAt >= RATE_WINDOW_MS) attempts.delete(trackedId);
      if (attempts.size < MAX_TRACKED_USERS) break;
    }
    if (attempts.size >= MAX_TRACKED_USERS) return { allowed: false, retryAfterSeconds: 60 };
  }

  const current = attempts.get(userId);
  if (!current || now - current.startedAt >= RATE_WINDOW_MS) {
    attempts.set(userId, { startedAt: now, count: 1 });
    return { allowed: true, retryAfterSeconds: 0 };
  }

  if (current.count >= MAX_REQUESTS_PER_USER) {
    return {
      allowed: false,
      retryAfterSeconds: Math.max(1, Math.ceil((RATE_WINDOW_MS - (now - current.startedAt)) / 1000)),
    };
  }

  current.count += 1;
  return { allowed: true, retryAfterSeconds: 0 };
}

export function runSingleFlight<T>(key: string, task: () => Promise<T>): Promise<T> {
  const current = inFlight.get(key);
  if (current) return current as Promise<T>;
  if (inFlight.size >= MAX_CONCURRENT_REQUESTS) throw new AssistantBusyError();

  const pending = Promise.resolve().then(task);
  inFlight.set(key, pending);
  void pending.finally(() => {
    if (inFlight.get(key) === pending) inFlight.delete(key);
  }).catch(() => undefined);
  return pending;
}

export function resetAssistantRequestGuardsForTests() {
  attempts.clear();
  inFlight.clear();
}
