import { expect, test } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.goto("/?demo=success");
});

test("ищет приглашения по названию и категории", async ({ page }) => {
  const search = page.getByRole("searchbox", {
    name: "Поиск по названию или категории",
  });

  await search.fill("керамика");
  await expect(
    page.getByRole("heading", { name: "Керамика: пробуем гончарный круг" }),
  ).toBeVisible();
  await expect(page.getByRole("article")).toHaveCount(1);

  await search.fill("Настольные игры");
  await expect(
    page.getByRole("heading", { name: "Вечер настольных игр" }),
  ).toBeVisible();
  await expect(page.getByRole("article")).toHaveCount(1);
});

test("очистка поиска снова показывает все явно демонстрационные карточки", async ({
  page,
}) => {
  const search = page.getByRole("searchbox", {
    name: "Поиск по названию или категории",
  });

  await search.fill("кино");
  await expect(page.getByRole("article")).toHaveCount(1);
  await page.getByRole("button", { name: "Очистить поиск" }).click();

  await expect(search).toHaveValue("");
  await expect(page.getByRole("article")).toHaveCount(6);
});

test("показывает понятное сообщение, если приглашений нет", async ({
  page,
}) => {
  const search = page.getByRole("searchbox", {
    name: "Поиск по названию или категории",
  });

  await search.fill("запрос без совпадений");
  await expect(
    page.getByRole("heading", { name: "Ничего не найдено" }),
  ).toBeVisible();
  await expect(page.locator("#invitation-results p")).toContainText(
    "запрос без совпадений",
  );
  await expect(
    page.getByRole("button", { name: "Очистить поиск" }),
  ).toBeVisible();
  await expect(page.getByRole("article")).toHaveCount(0);
});

test("поиск работает с обычными пробелами после форматирования карточки", async ({
  page,
}) => {
  const search = page.getByRole("searchbox", {
    name: "Поиск по названию или категории",
  });

  await search.fill("по набережной");

  const result = page.locator('article[data-category="Прогулки"]');
  await expect(result).toHaveCount(1);
  await expect(result.locator(".invitation-card__title")).toContainText(
    "Прогулка по набережной",
  );
  await expect(result.locator(".invitation-card__title")).toContainText(
    "по\u00a0набережной",
  );
});

test("демо-состояние не изменяет участие и поиск сохраняет выдачу", async ({
  page,
}) => {
  const search = page.getByRole("searchbox", {
    name: "Поиск по названию или категории",
  });
  const boardGames = page
    .getByRole("article")
    .filter({
      has: page.getByRole("heading", { name: "Вечер настольных игр" }),
    });

  await expect(boardGames.getByText("1/2")).toBeVisible();
  const demoAction = boardGames.getByRole("button", {
    name: "Демо-просмотр: Вечер настольных игр",
  });
  await expect(demoAction).toBeDisabled();
  await expect(boardGames.getByText("1/2")).toBeVisible();

  await search.fill("кино");
  await expect(page.getByRole("article")).toHaveCount(1);
  await search.fill("настольные игры");
  await expect(boardGames.getByText("1/2")).toBeVisible();
  await page.getByRole("button", { name: "Очистить поиск" }).click();
  await expect(page.getByRole("article")).toHaveCount(6);
  await expect(boardGames.getByText("1/2")).toBeVisible();
});

test("поиск и действие создания доступны с клавиатуры с видимым фокусом", async ({
  page,
}) => {
  const search = page.getByRole("searchbox", {
    name: "Поиск по названию или категории",
  });
  await search.focus();
  await expect(search).toBeFocused();

  await page.keyboard.press("Tab");
  const createAction = page.getByRole("link", { name: "Создать мероприятие" });
  await expect(createAction).toBeFocused();
  await expect(createAction).toHaveCSS("outline-style", "solid");
  await expect(createAction).toHaveAttribute("href", "/invitations/new");
  await createAction.press("Enter");
  await expect(page).toHaveURL(/\/invitations\/new(?:\?.*)?$/u);
});

test("главная страница не переполняет экран на трёх ширинах", async ({
  page,
}) => {
  for (const width of [375, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/?demo=success");

    await expect
      .poll(() =>
        page.evaluate(
          () => document.documentElement.scrollWidth - window.innerWidth,
        ),
      )
      .toBe(0);
  }
});

test("главный экран повторяет геометрию авторского форума и навигации", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1100 });
  await page.goto("/?demo=success");

  const geometry = await page.evaluate(() => {
    const display = document.querySelector(".device-display")!.getBoundingClientRect();
    const box = (selector: string) => {
      const rect = document.querySelector(selector)!.getBoundingClientRect();
      return { x: rect.x - display.x, y: rect.y - display.y, width: rect.width, height: rect.height };
    };
    const create = document.querySelector<HTMLAnchorElement>(".forum-action--create")!;
    const navArtwork = [...document.querySelectorAll<HTMLImageElement>(".bottom-nav__artwork")];
    return {
      display: { width: display.width, height: display.height },
      search: box(".forum-search-field"),
      segment: box(".forum-segment"),
      actions: box(".forum-actions"),
      feed: box(".forum-feed"),
      navigation: box(".bottom-nav"),
      createText: create.innerText,
      createImage: create.querySelector("img")?.getAttribute("src"),
      artwork: navArtwork.map((image) => ({ width: image.getBoundingClientRect().width, height: image.getBoundingClientRect().height })),
      feedBackground: getComputedStyle(document.querySelector(".forum-feed")!).backgroundColor,
      feedRadius: getComputedStyle(document.querySelector(".forum-feed")!).borderTopLeftRadius,
    };
  });

  expect(geometry.display).toEqual({ width: 402, height: 874 });
  expect(geometry.search.x).toBeCloseTo(18, 0);
  expect(geometry.search.y).toBeCloseTo(71, 0);
  expect(geometry.search.width).toBeCloseTo(366, 0);
  expect(geometry.search.height).toBeCloseTo(40, 0);
  expect(geometry.segment.y).toBeCloseTo(121, 0);
  expect(geometry.segment.height).toBeCloseTo(42, 0);
  expect(geometry.actions.y).toBeCloseTo(173, 0);
  expect(geometry.actions.height).toBeCloseTo(33, 0);
  expect(geometry.feed.y).toBeCloseTo(232, 0);
  expect(geometry.feed.width).toBeCloseTo(402, 0);
  expect(geometry.feedBackground).toBe("rgb(46, 46, 46)");
  expect(geometry.feedRadius).toBe("25px");
  expect(geometry.navigation.width).toBeCloseTo(365, 0);
  expect(geometry.navigation.height).toBeCloseTo(59, 0);
  expect(geometry.createText).toBe("");
  expect(geometry.createImage).toBe("/forum/create-event-lime.svg");
  expect(geometry.artwork).toEqual(Array.from({ length: 4 }, () => ({ width: 58, height: 40 })));
});
