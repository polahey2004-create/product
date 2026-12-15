export type NavigationTheme = "lime" | "pink";

export const NAVIGATION_ITEMS = [
  {
    label: "Помощник",
    href: "/assistant",
    icons: {
      default: "/navigation/AI_default.svg",
      lime: "/navigation/AI_pressed_green.svg",
      pink: "/navigation/AI_pressed_pink.svg",
    },
  },
  {
    label: "Главная",
    href: "/",
    icons: {
      default: "/navigation/main_default.svg",
      lime: "/navigation/main_pressed_green.svg",
      pink: "/navigation/main__pressed_pink.svg",
    },
  },
  {
    label: "Избранное",
    href: "/favorites",
    icons: {
      default: "/navigation/likes_default.svg",
      lime: "/navigation/likes_pressed_green.svg",
      pink: "/navigation/likes_pressed_pink.svg",
    },
  },
  {
    label: "Моя анкета",
    href: "/account",
    icons: {
      default: "/navigation/anketa_default.svg",
      lime: "/navigation/anketa_pressed_green.svg",
      pink: "/navigation/anketa__pressed_pink.svg",
    },
  },
] as const;

export function activeNavigationHref(pathname: string): string {
  const exactMatch = NAVIGATION_ITEMS.find(({ href }) => href !== "/" && (pathname === href || pathname.startsWith(`${href}/`)));
  return exactMatch?.href ?? "/";
}

export function navigationIcon(
  href: string,
  isActive: boolean,
  theme: NavigationTheme,
): string | undefined {
  const item = NAVIGATION_ITEMS.find((candidate) => candidate.href === href);
  if (!item) return undefined;
  return isActive ? item.icons[theme] : item.icons.default;
}
