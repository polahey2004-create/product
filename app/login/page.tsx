"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import {
  AuthBrand,
  AuthField,
  AuthFooter,
  AuthMessage,
  AuthShell,
  AuthSubmit,
  PasswordField,
} from "@/components/auth/auth-ui";
import { authErrorMessage } from "@/lib/auth/errors";
import { validateAuthForm, type AuthErrors } from "@/lib/auth/validation";
import { getSupabaseBrowserClient } from "@/lib/supabase/browser";
import { DemoLogin } from "@/components/auth/demo-login";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState<AuthErrors>({});
  const [message, setMessage] = useState("");
  const [success, setSuccess] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("confirmed") === "1") {
      setSuccess("Электронная почта подтверждена. Теперь можно войти.");
    }
    if (params.get("password") === "updated") {
      setSuccess("Пароль обновлён. Войдите с новым паролем.");
    }
    if (params.get("error") === "confirmation") {
      setMessage("Не удалось подтвердить ссылку. Запросите новое письмо.");
    }
    if (params.get("error") === "session") {
      setMessage("Не удалось проверить пользовательскую сессию. Войдите в аккаунт или повторите попытку.");
    }
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    setSuccess("");
    const nextErrors = validateAuthForm("login", { email, password });
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length) return;

    setLoading(true);
    try {
      const { error } = await getSupabaseBrowserClient().auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (error) throw error;
      router.push("/account");
    } catch (error) {
      setMessage(authErrorMessage(error, "login"));
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthShell className="auth-content--login">
      <AuthBrand compact />
      <form className="auth-form" onSubmit={submit} noValidate>
        <AuthField
          id="login-email"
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
          id="login-password"
          label="Пароль"
          placeholder="Введите пароль"
          autoComplete="current-password"
          value={password}
          onChange={(event) => setPassword(event.currentTarget.value)}
          error={errors.password}
        />
        <div className="auth-inline-link auth-inline-link--right">
          <Link href="/forgot-password">Забыли пароль?</Link>
        </div>
        <AuthMessage>{message}</AuthMessage>
        <AuthMessage variant="success">{success}</AuthMessage>
        <AuthSubmit loading={loading}>Войти</AuthSubmit>
      </form>
      <AuthFooter>
        Нет аккаунта? <Link href="/register">Зарегистрироваться</Link>
      </AuthFooter>
      <DemoLogin />
    </AuthShell>
  );
}
