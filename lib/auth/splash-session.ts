import { isAuthSessionMissingError } from "@supabase/supabase-js";

export function splashAuthErrorDestination(error: unknown) {
  return isAuthSessionMissingError(error) ? "/login" : "/login?error=session";
}
