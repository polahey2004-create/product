"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { AuthMessage } from "@/components/auth/auth-ui";
import { getSupabaseBrowserClient } from "@/lib/supabase/browser";

const accounts = [
  { id: "author", label: "Автор" },
  { id: "participant", label: "Участник" },
] as const;

export function DemoLogin() {
  const router = useRouter();
  const [loading, setLoading] = useState<string | null>(null);
  const [error, setError] = useState("");

  async function login(account: (typeof accounts)[number]["id"]) {
    setLoading(account);
    setError("");

    try {
      const response = await fetch("/api/auth/demo-login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        cache: "no-store",
        body: JSON.stringify({ account }),
      });
      const result = await response.json() as {
        session?: { access_token?: unknown; refresh_token?: unknown };
        message?: unknown;
      };

      if (!response.ok || typeof result.session?.access_token !== "string"
        || typeof result.session.refresh_token !== "string") {
        throw new Error(typeof result.message === "string"
          ? result.message
          : "Демонстрационный вход сейчас недоступен.");
      }

      const { error: sessionError } = await getSupabaseBrowserClient().auth.setSession({
        access_token: result.session.access_token,
        refresh_token: result.session.refresh_token,
      });
      if (sessionError) throw new Error("Не удалось сохранить сессию. Попробуйте ещё раз.");

      router.push("/");
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error
        ? caught.message
        : "Не удалось войти в демонстрационный аккаунт. Попробуйте позже.");
    } finally {
      setLoading(null);
    }
  }

  return (
    <section className="demo-login" aria-labelledby="demo-login-title">
      <div className="demo-login__heading">
        <h2 id="demo-login-title">Демонстрационный вход</h2>
        <p>Общие тестовые аккаунты: изменения видны другим проверяющим.</p>
      </div>
      <div className="demo-login__actions">
        {accounts.map(({ id, label }) => (
          <button
            key={id}
            className="demo-login__button"
            type="button"
            disabled={loading !== null}
            aria-busy={loading === id}
            onClick={() => void login(id)}
          >
            {loading === id ? "Входим…" : label}
          </button>
        ))}
      </div>
      <AuthMessage>{error}</AuthMessage>
    </section>
  );
}
