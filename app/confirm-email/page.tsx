"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  AuthHeading,
  AuthIllustration,
  AuthMessage,
  AuthShell,
  AuthSubmit,
} from "@/components/auth/auth-ui";
import { authErrorMessage } from "@/lib/auth/errors";
import { getSupabaseBrowserClient } from "@/lib/supabase/browser";

export default function ConfirmEmailPage() {
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [isSuccess, setIsSuccess] = useState(false);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    setEmail(new URLSearchParams(window.location.search).get("email") ?? "");
  }, []);

  async function resend() {
    setLoading(true);
    setMessage("");
    setIsSuccess(false);
    try {
      if (!email.trim()) {
        setMessage("Укажите почту на форме регистрации, чтобы отправить письмо повторно.");
        return;
      }
      const { error } = await getSupabaseBrowserClient().auth.resend({
        type: "signup",
        email: email.trim(),
        options: { emailRedirectTo: `${window.location.origin}/auth/callback?next=%2Faccount` },
      });
      if (error) throw error;
      setIsSuccess(true);
      setMessage("Если для этого адреса доступно подтверждение, письмо скоро придёт.");
    } catch (error) {
      setMessage(authErrorMessage(error, "resend"));
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthShell backHref="/register" navTitle="Регистрация" className="auth-content--confirm">
      <AuthIllustration src="/auth/radar-mail.svg" alt="Конверт с письмом подтверждения" />
      <AuthHeading>Проверьте почту</AuthHeading>
      <p className="auth-copy">
        Мы отправили письмо для подтверждения адреса{email ? <> <strong>{email}</strong></> : ""}.
        Перейдите по ссылке в письме, чтобы завершить регистрацию.
      </p>
      <AuthMessage variant={isSuccess ? "success" : "error"}>{message}</AuthMessage>
      <button className="auth-submit" type="button" onClick={resend} disabled={loading} aria-busy={loading}>
        {loading ? <span className="auth-spinner" aria-hidden="true" /> : null}
        <span>{loading ? "Отправляем…" : "Отправить повторно"}</span>
      </button>
      <p className="auth-footer">Уже подтвердили почту? <Link href="/login">Войти</Link></p>
    </AuthShell>
  );
}
