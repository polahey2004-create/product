"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { AuthHeading, AuthShell } from "@/components/auth/auth-ui";
import { getSupabaseBrowserClient } from "@/lib/supabase/browser";
import type { EmailOtpType } from "@supabase/supabase-js";

const allowedTypes = new Set<EmailOtpType>([
  "signup",
  "email",
  "recovery",
  "invite",
  "email_change",
]);

function safeDestination(value: string | null, type: EmailOtpType | null): string {
  if (type === "recovery") return "/reset-password";
  if (value === "/account" || value === "/reset-password") return value;
  return "/account";
}

export default function AuthCallbackPage() {
  const router = useRouter();

  useEffect(() => {
    let active = true;

    async function finishAuthentication() {
      const params = new URLSearchParams(window.location.search);
      const code = params.get("code");
      const tokenHash = params.get("token_hash");
      const rawType = params.get("type");
      const type = rawType && allowedTypes.has(rawType as EmailOtpType)
        ? (rawType as EmailOtpType)
        : null;
      const supabase = getSupabaseBrowserClient();
      let error: Error | null = null;

      if (code) {
        const result = await supabase.auth.exchangeCodeForSession(code);
        error = result.error;
      } else if (tokenHash && type) {
        const result = await supabase.auth.verifyOtp({ token_hash: tokenHash, type });
        error = result.error;
      }

      if (error) {
        if (active) router.replace("/login?error=confirmation");
        return;
      }

      const { data } = await supabase.auth.getSession();
      if (!data.session) {
        if (active) router.replace("/login?confirmed=1");
        return;
      }

      const destination = safeDestination(params.get("next"), type);
      if (active) {
        const suffix = type === "signup" || type === "email" ? "?confirmed=1" : "";
        router.replace(`${destination}${suffix}`);
      }
    }

    finishAuthentication().catch(() => {
      if (active) router.replace("/login?error=confirmation");
    });

    return () => { active = false; };
  }, [router]);

  return (
    <AuthShell>
      <AuthHeading>Проверяем ссылку</AuthHeading>
      <p className="auth-copy" role="status">Пожалуйста, подождите…</p>
    </AuthShell>
  );
}
