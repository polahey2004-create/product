"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import {
  AuthField,
  AuthFooter,
  AuthMessage,
  AuthShell,
  AuthHeading,
  AuthSubmit,
  PasswordField,
} from "@/components/auth/auth-ui";
import { authErrorMessage } from "@/lib/auth/errors";
import { normalizeUsername, validateAuthForm, type AuthErrors } from "@/lib/auth/validation";
import { getSupabaseBrowserClient } from "@/lib/supabase/browser";

export default function RegisterPage() {
  const router = useRouter();
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [passwordConfirm, setPasswordConfirm] = useState("");
  const [errors, setErrors] = useState<AuthErrors>({});
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    const nextErrors = validateAuthForm("register", {
      username,
      email,
      password,
      passwordConfirm,
    });
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length) return;

    setLoading(true);
    try {
      const origin = window.location.origin;
      const { data, error } = await getSupabaseBrowserClient().auth.signUp({
        email: email.trim(),
        password,
        options: {
          data: { username: normalizeUsername(username) },
          emailRedirectTo: `${origin}/auth/callback?next=%2Faccount`,
        },
      });
      if (error) throw error;

      if (data.session) {
        router.push("/account");
        return;
      }
      router.push(`/confirm-email?email=${encodeURIComponent(email.trim())}`);
    } catch (error) {
      setMessage(authErrorMessage(error, "register"));
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthShell backHref="/login">
      <AuthHeading>Регистрация</AuthHeading>
      <form className="auth-form" onSubmit={submit} noValidate>
        <AuthField
          id="register-username"
          label="Имя пользователя"
          type="text"
          name="username"
          autoComplete="username"
          placeholder="@username"
          autoCapitalize="none"
          maxLength={25}
          required
          value={username}
          onChange={(event) => setUsername(event.currentTarget.value)}
          error={errors.username}
        />
        <AuthField
          id="register-email"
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
        <PasswordField
          id="register-password"
          label="Пароль"
          placeholder="Придумайте пароль"
          autoComplete="new-password"
          value={password}
          onChange={(event) => setPassword(event.currentTarget.value)}
          error={errors.password}
          hint="Не менее 8 символов"
        />
        <PasswordField
          id="register-password-confirm"
          label="Повторите пароль"
          placeholder="Введите пароль ещё раз"
          autoComplete="new-password"
          value={passwordConfirm}
          onChange={(event) => setPasswordConfirm(event.currentTarget.value)}
          error={errors.passwordConfirm}
        />
        <AuthMessage>{message}</AuthMessage>
        <AuthSubmit loading={loading}>Зарегистрироваться</AuthSubmit>
      </form>
      <AuthFooter>
        Уже есть аккаунт? <Link href="/login">Войти</Link>
      </AuthFooter>
    </AuthShell>
  );
}
