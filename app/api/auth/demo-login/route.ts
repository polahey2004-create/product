import {
  consumeDemoLoginAttempt,
  isDemoAccountId,
  isDemoLoginEnabled,
} from "@/lib/auth/demo-login";

export const runtime = "nodejs";

const unavailable = () => Response.json(
  {
    error: "demo_login_unavailable",
    message: "Демонстрационный вход сейчас недоступен. Используйте обычную форму входа.",
  },
  { status: 404, headers: { "Cache-Control": "no-store" } },
);

function safeError(stage: string, status = 503) {
  // Keep diagnostics useful while excluding credentials, response bodies,
  // account identifiers, and upstream error messages from runtime logs.
  console.error("[auth.demo-login] failed", { stage, status });
  return Response.json(
    {
      error: "demo_login_failed",
      message: "Не удалось войти в демонстрационный аккаунт. Попробуйте позже.",
    },
    { status, headers: { "Cache-Control": "no-store" } },
  );
}

function requestIp(request: Request) {
  // Vercel's edge overwrites these forwarding headers. The deployment firewall
  // is the shared rate limit; the in-process bucket is an additional local guard.
  const forwarded = request.headers.get("x-forwarded-for")?.split(",", 1)[0]?.trim();
  return forwarded || request.headers.get("x-real-ip") || "unknown";
}

function isTrustedOrigin(originHeader: string, requestUrl: string) {
  try {
    const origin = new URL(originHeader);
    const requestOrigin = new URL(requestUrl);

    // Origin headers are serialized origins: paths, credentials, query strings,
    // and fragments are not accepted as alternate spellings.
    if (originHeader !== origin.origin) return false;
    if (origin.origin === requestOrigin.origin) return true;

    // Next dev can report the same loopback server under the other common
    // hostname (localhost vs 127.0.0.1). Allow only this alias pair, on the
    // same scheme and port, and only in local development.
    const localDevelopment = process.env.NODE_ENV === "development"
      && process.env.VERCEL_ENV !== "production";
    const loopbackHosts = new Set(["localhost", "127.0.0.1"]);
    return localDevelopment
      && origin.protocol === requestOrigin.protocol
      && origin.port === requestOrigin.port
      && loopbackHosts.has(origin.hostname)
      && loopbackHosts.has(requestOrigin.hostname);
  } catch {
    return false;
  }
}

async function readBoundedBody(request: Request, maxBytes: number) {
  const declaredLength = Number(request.headers.get("content-length"));
  if (Number.isFinite(declaredLength) && declaredLength > maxBytes) return null;
  if (!request.body) return null;

  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let length = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      length += value.byteLength;
      if (length > maxBytes) {
        await reader.cancel();
        return null;
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }

  const body = new Uint8Array(length);
  let offset = 0;
  for (const chunk of chunks) {
    body.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder().decode(body);
}

export async function POST(request: Request) {
  if (!isDemoLoginEnabled()) return unavailable();

  const origin = request.headers.get("origin");
  if (!origin) return safeError("origin_check", 403);
  if (!isTrustedOrigin(origin, request.url)) return safeError("origin_check", 403);

  const rate = consumeDemoLoginAttempt(requestIp(request));
  if (!rate.allowed) {
    return Response.json(
      { error: "rate_limited", message: "Слишком много попыток. Подождите и попробуйте снова." },
      {
        status: 429,
        headers: {
          "Cache-Control": "no-store",
          "Retry-After": String(rate.retryAfterSeconds),
        },
      },
    );
  }

  let account: unknown;
  try {
    const body = await readBoundedBody(request, 128);
    if (body === null) return safeError("request_body", 400);
    account = (JSON.parse(body) as { account?: unknown }).account;
  } catch {
    return safeError("request_body", 400);
  }

  if (!isDemoAccountId(account)) return safeError("account_selector", 400);

  const prefix = account === "author" ? "RADAR_DEMO_AUTHOR" : "RADAR_DEMO_PARTICIPANT";
  const email = process.env[`${prefix}_EMAIL`];
  const password = process.env[`${prefix}_PASSWORD`];
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!email || !password || !supabaseUrl || !publishableKey) return safeError("server_configuration");

  try {
    const baseUrl = new URL(supabaseUrl);
    if (baseUrl.protocol !== "https:" && baseUrl.hostname !== "localhost" && baseUrl.hostname !== "127.0.0.1") {
      return safeError("supabase_url_validation");
    }

    const authUrl = new URL("/auth/v1/token?grant_type=password", baseUrl);
    const response = await fetch(authUrl, {
      method: "POST",
      cache: "no-store",
      headers: {
        "Content-Type": "application/json",
        apikey: publishableKey,
      },
      body: JSON.stringify({ email, password }),
    });
    if (!response.ok) return safeError("supabase_password_grant", 502);

    let result: {
      access_token?: unknown;
      refresh_token?: unknown;
      token_type?: unknown;
      expires_in?: unknown;
    };
    try {
      result = await response.json() as typeof result;
    } catch {
      return safeError("supabase_token_response", 502);
    }
    if (typeof result.access_token !== "string" || typeof result.refresh_token !== "string") {
      return safeError("supabase_token_response", 502);
    }

    const roleResponse = await fetch(new URL("/rest/v1/rpc/current_app_role", baseUrl), {
      method: "POST",
      cache: "no-store",
      headers: {
        "Content-Type": "application/json",
        apikey: publishableKey,
        Authorization: `Bearer ${result.access_token}`,
      },
      body: "{}",
    });
    if (!roleResponse.ok) return safeError("current_app_role_rpc", 502);
    let role: unknown;
    try {
      role = await roleResponse.json();
    } catch {
      return safeError("current_app_role_response", 502);
    }
    if (role !== "user") return safeError("current_app_role_value", 403);

    // These are the standard short-lived Supabase session tokens required by
    // the existing browser SDK. Demo passwords and user metadata never leave
    // this server handler.
    return Response.json(
      {
        session: {
          access_token: result.access_token,
          refresh_token: result.refresh_token,
          token_type: typeof result.token_type === "string" ? result.token_type : "bearer",
          ...(typeof result.expires_in === "number" ? { expires_in: result.expires_in } : {}),
        },
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch {
    return safeError("upstream_network", 502);
  }
}
