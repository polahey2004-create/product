"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import type { User } from "@supabase/supabase-js";
import { AuthHeading, AuthMessage, AuthShell } from "@/components/auth/auth-ui";
import { authErrorMessage } from "@/lib/auth/errors";
import { getSupabaseBrowserClient } from "@/lib/supabase/browser";

type ProfileSummary = { username: string; avatar_url: string | null };

export default function AccountPage() {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<ProfileSummary | null>(null);
  const [role, setRole] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [signingOut, setSigningOut] = useState(false);
  const [message, setMessage] = useState("");
  const [confirmed, setConfirmed] = useState(false);

  useEffect(() => {
    let active = true;
    const supabase = getSupabaseBrowserClient();
    setConfirmed(new URLSearchParams(window.location.search).get("confirmed") === "1");

    async function loadAccount() {
      const { data, error } = await supabase.auth.getUser();
      if (error || !data.user) {
        if (active) router.replace("/login");
        return;
      }

      const [profileResult, roleResult] = await Promise.all([
        supabase.from("profiles").select("username, avatar_url").eq("id", data.user.id).maybeSingle(),
        supabase.rpc("current_app_role"),
      ]);
      if (!active) return;
      if (profileResult.error || roleResult.error) {
        setMessage("Не удалось загрузить профиль. Попробуйте обновить страницу.");
      } else {
        setUser(data.user);
        setProfile(profileResult.data);
        setRole(roleResult.data);
      }
      setLoading(false);
    }

    loadAccount().catch(() => {
      if (active) {
        setMessage("Не удалось загрузить профиль. Попробуйте обновить страницу.");
        setLoading(false);
      }
    });

    return () => { active = false; };
  }, [router]);

  async function signOut() {
    setSigningOut(true);
    setMessage("");
    try {
      const { error } = await getSupabaseBrowserClient().auth.signOut();
      if (error) throw error;
      router.replace("/login");
    } catch (error) {
      setMessage(authErrorMessage(error, "login"));
      setSigningOut(false);
    }
  }

  return (
    <AuthShell>
      <AuthHeading>Мой профиль</AuthHeading>
      {confirmed ? <AuthMessage variant="success">Почта подтверждена.</AuthMessage> : null}
      {loading ? <p className="auth-copy" role="status">Загружаем профиль…</p> : null}
      {!loading && user ? (
        <div className="auth-account">
          <p className="auth-account__name">{profile?.username ? `@${profile.username}` : "Профиль"}</p>
          <p className="auth-account__email">{user.email}</p>
          <p className="auth-account__role">
            Ваша роль: {role === "moderator" ? "модератор" : role === "user" ? "пользователь" : "не определена"}
          </p>
          <AuthMessage>{message}</AuthMessage>
          <button className="auth-submit auth-submit--secondary" type="button" onClick={signOut} disabled={signingOut}>
            {signingOut ? <span className="auth-spinner" aria-hidden="true" /> : null}
            <span>{signingOut ? "Выходим…" : "Выйти из аккаунта"}</span>
          </button>
          <Link className="auth-text-link" href="/">Вернуться к приглашениям</Link>
        </div>
      ) : null}
    </AuthShell>
  );
}
