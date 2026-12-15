"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { clearAssistantSession } from "@/lib/assistant/session";

type Theme = "lime" | "pink";
type ThemeContextValue = { theme: Theme; setTheme: (theme: Theme) => void; needsChoice: boolean; confirmChoice: (theme: Theme) => void };
const ThemeContext = createContext<ThemeContextValue | null>(null);
const key = (userId: string) => `radar-theme:${userId}`;
const AUTH_PATHS = new Set([
  "/welcome",
  "/login",
  "/register",
  "/confirm-email",
  "/forgot-password",
  "/reset-password",
  "/auth/callback",
]);

function savedThemeFor(userId: string): Theme | null {
  const saved = window.localStorage.getItem(key(userId));
  return saved === "lime" || saved === "pink" ? saved : null;
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [theme, setThemeState] = useState<Theme>("lime");
  const [userId, setUserId] = useState<string | null>(null);
  const [needsChoice, setNeedsChoice] = useState(false);
  const pathname = usePathname();
  const pathnameRef = useRef(pathname);
  pathnameRef.current = pathname;

  useEffect(() => {
    let active = true;
    let unsubscribe = () => {};
    let activeUserId: string | null | undefined;
    import("@/lib/supabase/browser").then(({ getSupabaseBrowserClient }) => {
      if (!active) return;
      const supabase = getSupabaseBrowserClient();
      const applyUser = (id: string | null) => {
        if (!active) return;
        if (activeUserId !== undefined && activeUserId !== id) {
          clearAssistantSession(window.sessionStorage);
        } else if (activeUserId === undefined && id === null) {
          clearAssistantSession(window.sessionStorage);
        }
        activeUserId = id;
        setUserId(id);
        if (!id) {
          setThemeState("lime");
          setNeedsChoice(false);
          return;
        }
        const saved = savedThemeFor(id);
        setThemeState(saved ?? "lime");
        setNeedsChoice(!saved && pathnameRef.current !== "/theme" && !AUTH_PATHS.has(pathnameRef.current));
      };

      const { data: authListener } = supabase.auth.onAuthStateChange((event, session) => {
        if (event === "SIGNED_OUT") applyUser(null);
        else if (event === "SIGNED_IN" || event === "USER_UPDATED") applyUser(session?.user.id ?? null);
      });
      unsubscribe = () => authListener.subscription.unsubscribe();
      return supabase.auth.getUser().then(({ data, error }) => {
        if (error) throw error;
        applyUser(data.user?.id ?? null);
      });
    }).catch(() => { if (active) setNeedsChoice(false); });
    return () => { active = false; unsubscribe(); };
  }, []);

  useEffect(() => {
    if (!userId || AUTH_PATHS.has(pathname) || pathname === "/theme") {
      setNeedsChoice(false);
      return;
    }
    setNeedsChoice(savedThemeFor(userId) === null);
  }, [pathname, userId]);

  const setTheme = useCallback((next: Theme) => {
    setThemeState(next);
    if (userId) window.localStorage.setItem(key(userId), next);
  }, [userId]);
  const confirmChoice = useCallback((next: Theme) => { setTheme(next); setNeedsChoice(false); }, [setTheme]);

  const effectiveTheme = AUTH_PATHS.has(pathname) ? "lime" : theme;
  return <ThemeContext.Provider value={{ theme: effectiveTheme, setTheme, needsChoice, confirmChoice }}><div data-theme={effectiveTheme} className="app-root">{children}</div></ThemeContext.Provider>;
}

export function useRadarTheme() {
  const value = useContext(ThemeContext);
  if (!value) throw new Error("useRadarTheme must be used within ThemeProvider");
  return value;
}
