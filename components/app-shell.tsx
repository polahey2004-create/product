"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useRadarTheme } from "@/components/theme-provider";
import { DeviceFrameArtwork } from "@/components/device-frame-artwork";
import { activeNavigationHref, NAVIGATION_ITEMS, navigationIcon } from "@/lib/navigation";

const authPaths = ["/welcome", "/login", "/register", "/confirm-email", "/forgot-password", "/reset-password", "/auth/callback"];

export function AppShell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const { theme, needsChoice } = useRadarTheme();
  const isAuth = authPaths.some((item) => path === item);
  const isLogin = path === "/login";
  const isThemePage = path === "/theme";
  const isProfilePage = path === "/account/profile";
  const isNewInvitationPage = path === "/invitations/new";
  const isInvitationEditPage = /^\/invitations\/[^/]+\/edit$/.test(path);
  const isInvitationDetail = /^\/invitations\/[^/]+$/.test(path);
  const isAssistantPage = path === "/assistant";
  const currentHref = activeNavigationHref(path);
  const router = useRouter();
  return <div className={`device-stage${isAuth ? " device-stage--auth" : ""}${isLogin ? " device-stage--login" : ""}`}>
    <div className="device-frame">
      <div className="device-display">
        <main className={`device-screen${path === "/" ? " device-screen--forum" : ""}${isProfilePage ? " device-screen--profile" : ""}${isNewInvitationPage ? " device-screen--new-invitation" : ""}${isInvitationEditPage ? " device-screen--invitation-edit" : ""}${isInvitationDetail ? " device-screen--invitation-detail" : ""}${isAssistantPage ? " device-screen--assistant" : ""}`}>{children}</main>
        {!isAuth && !isThemePage && !isProfilePage && !isNewInvitationPage && !isInvitationDetail && !isAssistantPage ? <div className="bottom-nav-shade" aria-hidden="true" /> : null}
        {!isAuth && !isThemePage && !isProfilePage && !isNewInvitationPage && !isInvitationDetail && <nav className="bottom-nav" aria-label="Основная навигация">{NAVIGATION_ITEMS.map(({ label, href }) => {
          const isActive = currentHref === href;
          return <Link key={href} href={href} aria-label={label} aria-current={isActive ? "page" : undefined} className={isActive ? "is-active" : ""}>
            <Image className="bottom-nav__artwork" src={navigationIcon(href, isActive, theme)!} width={58} height={40} alt="" aria-hidden="true" />
          </Link>;
        })}</nav>}
        <div className="device-status" aria-label="9:41, мобильная сеть, Wi-Fi, заряд аккумулятора">
          <img className="device-status-artwork" src="/device/iphone-17-pro-status.svg" alt="" aria-hidden="true" />
          <img className="device-status__island" src="/device/iphone-17-pro-island.svg" alt="" aria-hidden="true" />
        </div>
      </div>
      <DeviceFrameArtwork />
    </div>
    {needsChoice && !isAuth && path !== "/theme" ? <div className="theme-gate" role="dialog" aria-modal="true"><section><Image src="/radar-logo.svg" width={64} height={64} alt="Радар"/><h2>Выбери цветовую тему</h2><p>Оформление можно будет изменить в настройках профиля.</p><button onClick={() => router.push("/theme")}>Выбрать тему</button></section></div> : null}
  </div>;
}
