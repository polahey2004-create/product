"use client";

import Image from "next/image";
import { useRouter } from "next/navigation";
import { useRadarTheme } from "@/components/theme-provider";

export default function ThemePage() {
  const { theme, setTheme, confirmChoice } = useRadarTheme();
  const router = useRouter();
  return <section className="theme-page"><h1 className="type-heading">Выбери тему</h1><p>Предпросмотр оформления приложения</p><div className="theme-options">
    {(["lime", "pink"] as const).map((value) => <button key={value} className={`theme-option theme-option--${value}${theme === value ? " is-selected" : ""}`} aria-pressed={theme === value} onClick={() => setTheme(value)}><Image src="/radar-logo.svg" width={72} height={72} alt=""/><strong>{value === "lime" ? "Лаймовая" : "Розовая"}</strong><span>РАДАР · ФОРУМ</span><i>Пойду!</i></button>)}
  </div><button className="theme-confirm" onClick={() => { confirmChoice(theme); router.replace("/"); }}>Подтвердить выбор</button></section>;
}
