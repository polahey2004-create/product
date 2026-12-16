"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { getSupabaseBrowserClient } from "@/lib/supabase/browser";
import { splashAuthErrorDestination } from "@/lib/auth/splash-session";
import { SplashScreen } from "@/components/splash-screen";

const MINIMUM_SPLASH_MS = 2_000;

export function SplashGate() {
  const [leaving, setLeaving] = useState(false);
  const router = useRouter();

  useEffect(() => {
    let active = true;
    const started = Date.now();
    const timers: number[] = [];
    const finish = (destination: string) => {
      const elapsed = Date.now() - started;
      timers.push(window.setTimeout(() => {
        if (!active) return;
        setLeaving(true);
        timers.push(window.setTimeout(() => { if (active) router.replace(destination); }, 300));
      }, Math.max(0, MINIMUM_SPLASH_MS - elapsed)));
    };
    try {
      getSupabaseBrowserClient().auth.getUser().then(({ data, error }) => {
        if (!active) return;
        if (error) { finish(splashAuthErrorDestination(error)); return; }
        if (!data.user) { finish("/login"); return; }
        const theme = window.localStorage.getItem(`radar-theme:${data.user.id}`);
        finish(theme === "lime" || theme === "pink" ? "/" : "/theme");
      }).catch((error: unknown) => finish(splashAuthErrorDestination(error)));
    } catch (error) { finish(splashAuthErrorDestination(error)); }
    return () => { active = false; timers.forEach(window.clearTimeout); };
  }, [router]);

  return <div className={`radar-splash-overlay${leaving ? " is-leaving" : ""}`}><SplashScreen /></div>;
}
