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
  await expect(page.getByText(/По запросу «запрос без совпадений»/)).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Очистить поиск" }),
  ).toBeVisible();
  await expect(page.getByRole("article")).toHaveCount(0);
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
