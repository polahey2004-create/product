"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { useRadarTheme } from "@/components/theme-provider";
import { getSupabaseBrowserClient } from "@/lib/supabase/browser";

type ProfileView = { username: string; email: string; avatarUrl: string | null };

export function ProfileSettings() {
  const router = useRouter();
  const { theme, setTheme } = useRadarTheme();
  const [profile, setProfile] = useState<ProfileView | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [signingOut, setSigningOut] = useState(false);

  const loadProfile = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const supabase = getSupabaseBrowserClient();
      const { data: authData, error: authError } = await supabase.auth.getUser();
      if (authError) throw authError;
      if (!authData.user) {
        router.replace("/login");
        return;
      }

      const { data: profileData, error: profileError } = await supabase
        .from("profiles")
        .select("username, avatar_url")
        .eq("id", authData.user.id)
        .maybeSingle();
      if (profileError) throw profileError;
      if (!profileData) throw new Error("Профиль не найден.");

      setProfile({
        username: profileData.username,
        email: authData.user.email ?? "",
        avatarUrl: profileData.avatar_url,
      });
    } catch {
      setError("Не удалось загрузить профиль. Попробуйте ещё раз.");
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    void loadProfile();
  }, [loadProfile]);

  async function signOut() {
    setSigningOut(true);
    setError("");
    const { error: signOutError } = await getSupabaseBrowserClient().auth.signOut();
    if (signOutError) {
      setError("Не удалось выйти из аккаунта. Попробуйте ещё раз.");
      setSigningOut(false);
      return;
    }
    router.replace("/login");
  }

  return (
    <section className="profile-settings" aria-labelledby="profile-settings-title">
      <header className="profile-settings__topbar">
        <Link className="profile-settings__back" href="/account" aria-label="Назад к моей анкете">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m15 4-8 8 8 8" /></svg>
        </Link>
        <h1 id="profile-settings-title" className="profile-settings__title type-heading">Профиль</h1>
        <span aria-hidden="true" />
      </header>

      {loading ? <p className="profile-settings__message" role="status">Загружаем профиль…</p> : null}
      {error ? <p className="profile-settings__message profile-settings__message--error" role="alert">{error}</p> : null}
      {error && !profile ? <button className="profile-settings__retry" type="button" onClick={() => void loadProfile()}>Попробовать снова</button> : null}

      {profile ? <>
        <div className="profile-settings__identity">
          <span className={`profile-settings__avatar${profile.avatarUrl ? "" : " is-fallback"}`}>
            <img src={profile.avatarUrl || "/forum/avatar.svg"} alt="" />
          </span>
          <button className="profile-settings__photo" type="button" disabled aria-describedby="profile-photo-unavailable">
            Выбрать фото
          </button>
          <span className="profile-settings__unavailable" id="profile-photo-unavailable">Загрузка фото пока недоступна</span>
        </div>

        <div className="profile-settings__fields">
          <label className="profile-settings__field">
            <span>Имя пользователя</span>
            <input value={`@${profile.username}`} readOnly aria-readonly="true" />
          </label>
          <label className="profile-settings__field">
            <span>Электронная почта</span>
            <input type="email" value={profile.email} readOnly aria-readonly="true" />
          </label>
        </div>

        <fieldset className="profile-settings__themes">
          <legend>Тема приложения</legend>
          <div className="profile-settings__theme-options">
            {(["lime", "pink"] as const).map((value) => (
              <button
                className={`profile-settings__theme profile-settings__theme--${value}${theme === value ? " is-selected" : ""}`}
                type="button"
                key={value}
                aria-pressed={theme === value}
                onClick={() => setTheme(value)}
              >
                <img src={value === "lime" ? "/radar-logo.svg" : "/themes/radar-logo-pink.svg"} alt="" />
                <span>{value === "lime" ? "Лаймовая" : "Розовая"}</span>
              </button>
            ))}
          </div>
        </fieldset>
      </> : null}

      <button className="profile-settings__signout" type="button" disabled={signingOut || loading} onClick={() => void signOut()}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10 17l5-5-5-5M15 12H3M12 3h6a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-6" /></svg>
        <span>{signingOut ? "Выходим…" : "Выйти"}</span>
      </button>
    </section>
  );
}
