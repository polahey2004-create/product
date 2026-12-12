import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { expect, test, type Page } from "@playwright/test";

const outputDirectory = join(process.cwd(), "docs", "screens");
const detail = (state: string) => `/invitations/board-games?demo=${state}`;

async function capture(page: Page, route: string, name: string, width: number) {
  await page.setViewportSize({ width, height: 900 });
  await page.goto(route);
  await expect(page.locator("body")).toBeVisible();
  if (route.includes("demo=server-error")) {
    await page.getByLabel("Название мероприятия *").fill("Тестовое демонстрационное событие");
    await page.getByLabel("Категория *").fill("Локальная категория");
    await page.getByLabel("Дата и время *").fill("2027-01-15T18:30");
    await page.getByLabel("Место встречи *").fill("Вымышленная тестовая точка");
    await page.getByLabel("Сколько человек ищете? *").fill("2");
    await page.getByRole("button", { name: route.includes("/edit") ? "Сохранить" : "Опубликовать" }).click();
    await expect(page.locator(".radar-inline-message--error")).toContainText("Демонстрационная серверная ошибка");
  }
  await page.screenshot({ path: join(outputDirectory, name), fullPage: true });
}

test("сохраняет демонстрационные экраны КТ-2 без доступа к реальным данным", async ({ page }) => {
  mkdirSync(outputDirectory, { recursive: true });
  const states = ["loading", "empty", "error", "success"];
  const mobileCases = [
    ...states.map((state) => ({ route: `/?demo=${state}`, name: `home-${state}-375.png` })),
    ...states.map((state) => ({ route: detail(state), name: `detail-${state}-375.png` })),
    ...states.map((state) => ({ route: `/invitations/new?demo=${state}`, name: `create-${state}-375.png` })),
    { route: "/invitations/new?demo=validation", name: "create-validation-375.png" },
    { route: "/invitations/new?demo=server-error", name: "create-server-error-375.png" },
    ...states.map((state) => ({ route: `/invitations/board-games/edit?demo=${state}`, name: `edit-${state}-375.png` })),
    { route: "/invitations/board-games/edit?demo=validation", name: "edit-validation-375.png" },
    { route: "/invitations/board-games/edit?demo=server-error", name: "edit-server-error-375.png" },
    ...states.map((state) => ({ route: `/account?demo=${state}`, name: `account-${state}-375.png` })),
  ];
  for (const screen of mobileCases) await capture(page, screen.route, screen.name, 375);

  for (const width of [768, 1440]) {
    for (const state of states) await capture(page, `/?demo=${state}`, `home-${state}-${width}.png`, width);
    for (const [route, name] of [
      [detail("success"), "detail-success"],
      ["/invitations/new?demo=success", "create-success"],
      ["/invitations/board-games/edit?demo=success", "edit-success"],
      ["/account?demo=success", "account-success"],
    ] as const) {
      await capture(page, route, `${name}-${width}.png`, width);
    }
  }
});
