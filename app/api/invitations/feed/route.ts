import { createClient } from "@supabase/supabase-js";

export const dynamic = "force-dynamic";

const UNAVAILABLE_RESPONSE = {
  error: "invitation_feed_unavailable",
  message: "Не удалось загрузить приглашения. Попробуйте ещё раз позже.",
};

const SAFE_ERROR_TYPES = new Set([
  "AuthApiError",
  "ConfigurationError",
  "Error",
  "FetchError",
  "FunctionsFetchError",
  "PostgrestError",
  "TypeError",
]);

function safeErrorDetails(error: unknown) {
  if (!error || typeof error !== "object") return { errorType: "UpstreamError" };

  const candidate = error as { name?: unknown; code?: unknown; status?: unknown };
  const errorType = typeof candidate.name === "string" && SAFE_ERROR_TYPES.has(candidate.name)
    ? candidate.name
    : "UpstreamError";
  const status = typeof candidate.status === "number" && Number.isInteger(candidate.status)
    && candidate.status >= 400 && candidate.status <= 599
    ? candidate.status
    : undefined;
  const code = typeof candidate.code === "string"
    && (/^[0-9A-Z]{5}$/.test(candidate.code) || /^PGRST\d{3}$/.test(candidate.code))
    ? candidate.code
    : undefined;

  return {
    errorType,
    ...(status ? { status } : {}),
    ...(code ? { code } : {}),
  };
}

export async function GET() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

  if (!url || !publishableKey) {
    console.error("[forum.feed] Supabase public configuration is missing");
    return Response.json(UNAVAILABLE_RESPONSE, { status: 503, headers: { "Cache-Control": "no-store" } });
  }

  try {
    const supabase = createClient(url, publishableKey, {
      auth: {
        autoRefreshToken: false,
        detectSessionInUrl: false,
        persistSession: false,
      },
    });
    const { data, error } = await supabase.rpc("get_invitation_feed");

    if (error) {
      console.error("[forum.feed] get_invitation_feed failed", safeErrorDetails(error));
      return Response.json(UNAVAILABLE_RESPONSE, { status: 503, headers: { "Cache-Control": "no-store" } });
    }

    return Response.json(data ?? [], { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("[forum.feed] get_invitation_feed request failed", safeErrorDetails(error));
    return Response.json(UNAVAILABLE_RESPONSE, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
