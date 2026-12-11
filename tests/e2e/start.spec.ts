import { test, expect } from "@playwright/test";
test("стартовый экран и запрос к серверу доступны без ключей", async ({
  page,
}) => {
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "Найди компанию на мероприятие" }),
  ).toBeVisible();

  const healthResponse = await page.request.get("/api/health");
  expect(healthResponse.ok()).toBeTruthy();
  expect(await healthResponse.json()).toMatchObject({ ok: true });
});
