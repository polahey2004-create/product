export const DEMO_ACCOUNT_IDS = ["author", "participant"] as const;
export type DemoAccountId = (typeof DEMO_ACCOUNT_IDS)[number];

const WINDOW_MS = 60_000;
const MAX_ATTEMPTS = 5;
const MAX_TRACKED_KEYS = 10_000;
const attemptWindows = new Map<string, { startedAt: number; count: number }>();

export function isDemoAccountId(value: unknown): value is DemoAccountId {
  return value === "author" || value === "participant";
}

export function isDemoLoginEnabled() {
  return process.env.RADAR_DEMO_LOGIN_ENABLED === "true"
    && process.env.VERCEL_ENV !== "production";
}

export function consumeDemoLoginAttempt(key: string, now = Date.now()) {
  if (attemptWindows.size >= MAX_TRACKED_KEYS && !attemptWindows.has(key)) {
    for (const [trackedKey, window] of attemptWindows) {
      if (now - window.startedAt >= WINDOW_MS) attemptWindows.delete(trackedKey);
      if (attemptWindows.size < MAX_TRACKED_KEYS) break;
    }
    if (attemptWindows.size >= MAX_TRACKED_KEYS) {
      return { allowed: false, retryAfterSeconds: 60 };
    }
  }

  const current = attemptWindows.get(key);
  if (!current || now - current.startedAt >= WINDOW_MS) {
    attemptWindows.set(key, { startedAt: now, count: 1 });
    return { allowed: true, retryAfterSeconds: 0 };
  }

  if (current.count >= MAX_ATTEMPTS) {
    return {
      allowed: false,
      retryAfterSeconds: Math.max(1, Math.ceil((WINDOW_MS - (now - current.startedAt)) / 1000)),
    };
  }

  current.count += 1;
  return { allowed: true, retryAfterSeconds: 0 };
}

export function resetDemoLoginRateLimitForTests() {
  attemptWindows.clear();
}
