"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import {
  AuthHeading,
  AuthIllustration,
  AuthMessage,
  AuthShell,
  AuthSubmit,
  PasswordField,
} from "@/components/auth/auth-ui";
import { authErrorMessage } from "@/lib/auth/errors";
import { validateAuthForm, type AuthErrors } from "@/lib/auth/validation";
import { getSupabaseBrowserClient } from "@/lib/supabase/browser";

export default function ResetPasswordPage() {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [passwordConfirm, setPasswordConfirm] = useState("");
  const [errors, setErrors] = useState<AuthErrors>({});
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    const nextErrors = validateAuthForm("reset", { password, passwordConfirm });
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length) return;

    setLoading(true);
    try {
      const { error } = await getSupabaseBrowserClient().auth.updateUser({ password });
      if (error) throw error;
      router.replace("/login?password=updated");
    } catch (error) {
      setMessage(authErrorMessage(error, "reset"));
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthShell backHref="/login" navTitle="Восстановление пароля" className="auth-content--reset">
      <AuthIllustration src="/auth/radar-lock.svg" alt="Защищённый замок" />
      <AuthHeading>Новый пароль</AuthHeading>
      <p className="auth-copy">Придумайте пароль и введите его ещё раз для подтверждения.</p>
      <form className="auth-form" onSubmit={submit} noValidate>
        <PasswordField
          id="reset-password"
          label="Новый пароль"
          placeholder="Придумайте пароль"
          autoComplete="new-password"
          value={password}
          onChange={(event) => setPassword(event.currentTarget.value)}
          error={errors.password}
          hint="Не менее 8 символов"
        />
        <PasswordField
          id="reset-password-confirm"
          label="Повторите пароль"
          placeholder="Введите пароль ещё раз"
          autoComplete="new-password"
          value={passwordConfirm}
          onChange={(event) => setPasswordConfirm(event.currentTarget.value)}
          error={errors.passwordConfirm}
        />
        <AuthMessage>{message}</AuthMessage>
        <AuthSubmit loading={loading}>Сохранить пароль</AuthSubmit>
      </form>
    </AuthShell>
  );
}
