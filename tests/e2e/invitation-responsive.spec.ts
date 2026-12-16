import { expect, test } from "@playwright/test";

const pages = [
  { route: "/invitations/board-games?demo=success", name: "детали мероприятия" },
  { route: "/invitations/new?demo=validation", name: "форма создания", form: true },
  { route: "/invitations/board-games/edit?demo=validation", name: "форма редактирования", form: true },
  { route: "/account?demo=success", name: "личный кабинет" },
];

test("внутренние экраны адаптивны на 375, 768 и 1440 px", async ({ page }) => {
  for (const width of [375, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });

    for (const screen of pages) {
      await page.goto(screen.route);
      // The app shell and page content both use semantic <main> elements.
      // Check the device viewport instead of an ambiguous strict-mode locator.
      await expect(page.locator(".device-screen")).toBeVisible();
      if (screen.form) {
        await expect(page.getByLabel("Название мероприятия *")).toBeVisible();
        await expect(page.getByRole("button", { name: /^(Опубликовать|Сохранить изменения)$/u })).toBeVisible();
      }

      const { scrollWidth, clientWidth } = await page.evaluate(() => ({
        scrollWidth: document.documentElement.scrollWidth,
        clientWidth: document.documentElement.clientWidth,
      }));
      expect(scrollWidth, `${screen.name} at ${width}px must not scroll horizontally`).toBeLessThanOrEqual(clientWidth);
    }
  }
});
