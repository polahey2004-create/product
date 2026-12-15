"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import {
  AuthField,
  AuthHeading,
  AuthIllustration,
  AuthMessage,
  AuthShell,
  AuthSubmit,
} from "@/components/auth/auth-ui";
import { authErrorMessage } from "@/lib/auth/errors";
import { validateAuthForm, type AuthErrors } from "@/lib/auth/validation";
import { getSupabaseBrowserClient } from "@/lib/supabase/browser";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [errors, setErrors] = useState<AuthErrors>({});
  const [message, setMessage] = useState("");
  const [success, setSuccess] = useState(false);
  const [loading, setLoading] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    setSuccess(false);
    const nextErrors = validateAuthForm("forgot", { email });
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length) return;

    setLoading(true);
    try {
      const { error } = await getSupabaseBrowserClient().auth.resetPasswordForEmail(email.trim(), {
        redirectTo: `${window.location.origin}/auth/callback?next=%2Freset-password`,
      });
      if (error) throw error;
      setSuccess(true);
      setMessage("Если аккаунт с таким адресом существует, письмо со ссылкой уже отправлено.");
    } catch (error) {
      setMessage(authErrorMessage(error, "forgot"));
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthShell backHref="/login" navTitle="Восстановление пароля" className="auth-content--forgot">
      <AuthIllustration src="/auth/radar-key.svg" alt="Ключ для восстановления доступа" />
      <AuthHeading>Забыли пароль?</AuthHeading>
      <p className="auth-copy">Укажите электронную почту — отправим ссылку для создания нового пароля.</p>
      <form className="auth-form" onSubmit={submit} noValidate>
        <AuthField
          id="forgot-email"
          label="Электронная почта"
          type="email"
          name="email"
          autoComplete="email"
          inputMode="email"
          placeholder="name@example.com"
          required
          value={email}
          onChange={(event) => setEmail(event.currentTarget.value)}
          error={errors.email}
        />
        <AuthMessage variant={success ? "success" : "error"}>{message}</AuthMessage>
        <AuthSubmit loading={loading}>Отправить ссылку</AuthSubmit>
      </form>
      <p className="auth-footer"><Link href="/login">Вернуться ко входу</Link></p>
    </AuthShell>
  );
}
