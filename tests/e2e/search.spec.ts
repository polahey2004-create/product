import { expect, test } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.goto("/");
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

test("очистка поиска снова показывает все демонстрационные карточки", async ({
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

test("участие можно подтвердить и отменить; состояние сохраняется при поиске", async ({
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
  await boardGames
    .getByRole("button", {
      name: "Присоединиться: Вечер настольных игр",
    })
    .click();
  await expect(boardGames.getByText("2/2")).toBeVisible();
  await expect(
    boardGames.getByRole("button", {
      name: "Отменить участие: Вечер настольных игр",
    }),
  ).toHaveText("Не пойду");

  await search.fill("кино");
  await expect(page.getByRole("article")).toHaveCount(1);
  await search.fill("настольные игры");
  await expect(boardGames.getByText("2/2")).toBeVisible();
  await page.getByRole("button", { name: "Очистить поиск" }).click();
  await expect(page.getByRole("article")).toHaveCount(6);
  await expect(boardGames.getByText("2/2")).toBeVisible();

  await boardGames
    .getByRole("button", {
      name: "Отменить участие: Вечер настольных игр",
    })
    .click();
  await expect(boardGames.getByText("1/2")).toBeVisible();
  await expect(
    boardGames.getByRole("button", {
      name: "Присоединиться: Вечер настольных игр",
    }),
  ).toHaveText("Пойду!");
});

test("карточками можно управлять клавиатурой с видимым фокусом", async ({
  page,
}) => {
  await page.keyboard.press("Tab");
  const search = page.getByRole("searchbox", {
    name: "Поиск по названию или категории",
  });
  await expect(search).toBeFocused();

  await page.keyboard.press("Tab");
  const join = page.getByRole("button", {
    name: "Присоединиться: Вечер настольных игр",
  });
  await expect(join).toBeFocused();
  await expect(join).toHaveCSS("outline-style", "solid");

  await page.keyboard.press("Enter");
  await expect(page.getByRole("article").first().getByText("2/2")).toBeVisible();
  await page.keyboard.press("Space");
  await expect(page.getByRole("article").first().getByText("1/2")).toBeVisible();
});

test("главная страница не переполняет экран на трёх ширинах", async ({
  page,
}) => {
  for (const width of [375, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/");

    await expect
      .poll(() =>
        page.evaluate(
          () => document.documentElement.scrollWidth - window.innerWidth,
        ),
      )
      .toBe(0);
  }
});
