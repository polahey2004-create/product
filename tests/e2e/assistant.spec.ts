import { expect, test } from "@playwright/test";

const USER_ID = "00000000-0000-4000-8000-000000000101";
const EVENT_ID = "00000000-0000-4000-8000-000000000201";

test("сохраняет интересы и историю при переходе из помощника и передаёт их в продолжение", async ({ page }) => {
  const user = {
    id: USER_ID,
    aud: "authenticated",
    role: "authenticated",
    email: "assistant-e2e@example.test",
    app_metadata: { provider: "email", providers: ["email"] },
    user_metadata: {},
    created_at: "2026-01-01T00:00:00.000Z",
  };

  await page.addInitScript(({ userId, sessionUser }) => {
    localStorage.setItem("sb-127-auth-token", JSON.stringify({
      access_token: "e2e-access-token",
      token_type: "bearer",
      expires_in: 3_600,
      expires_at: Math.floor(Date.now() / 1_000) + 3_600,
      refresh_token: "e2e-refresh-token",
      user: sessionUser,
    }));
    localStorage.setItem(`radar-theme:${userId}`, "lime");
    sessionStorage.setItem("e2e-user-id", userId);
  }, { userId: USER_ID, sessionUser: user });

  await page.route("**/auth/v1/user", async (route) => route.fulfill({ json: user }));
  await page.route("**/rest/v1/**", async (route) => {
    const url = new URL(route.request().url());
    if (url.pathname.endsWith("/profiles")) {
      return route.fulfill({ json: { id: USER_ID, username: "e2e_user", avatar_url: null } });
    }
    if (url.pathname.endsWith("/rpc/current_app_role")) return route.fulfill({ json: "user" });
    return route.fulfill({ json: [] });
  });
  await page.route("**/api/invitations/feed", async (route) => route.fulfill({ json: [{
    invitation_id: EVENT_ID,
    title: "Концерт Мукки",
    description: "Живая музыка, танцы и компания для общения с друзьями.",
    category: "Музыка и общение",
    event_at: "2027-01-10T19:00:00+03:00",
    location: "Клуб на набережной",
    max_participants: 8,
    participant_count: 2,
    status: "published",
    created_at: "2026-12-01T10:00:00.000Z",
    updated_at: "2026-12-01T10:00:00.000Z",
    author_username: "organizer",
    author_avatar_url: null,
  }] }));

  const requests: Array<Record<string, unknown>> = [];
  await page.route("**/api/assistant/recommend", async (route) => {
    const body = route.request().postDataJSON() as Record<string, unknown>;
    requests.push(body);
    await route.fulfill({ json: {
      status: "recommendations",
      message: requests.length === 1 ? "Тебе может понравиться этот вечер." : "Да, это тот концерт.",
      recommendations: [{
        event: { invitation_id: EVENT_ID },
        reason: "В описании: «Живая музыка, танцы и компания для общения с друзьями».",
      }],
    } });
  });

  await page.goto("/assistant");
  const input = page.getByRole("textbox", { name: "Куда пойдем?" });
  await input.fill("Я люблю слушать музыку, тусить с друзьями и танцевать");
  await page.getByRole("button", { name: "Отправить запрос" }).click();
  await expect(page.getByText("Тебе может понравиться этот вечер.")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Концерт Мукки" })).toBeVisible();

  await page.getByRole("link", { name: /Главная/ }).click();
  await page.getByRole("link", { name: /Помощник/ }).click();
  await expect(page.getByText("Я люблю слушать музыку, тусить с друзьями и танцевать")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Концерт Мукки" })).toBeVisible();

  await input.fill("а Мукка?");
  await page.getByRole("button", { name: "Отправить запрос" }).click();
  await expect(page.getByText("Да, это тот концерт.")).toBeVisible();
  expect(requests).toHaveLength(2);
  expect(requests[1]?.query).toBe("а Мукка?");
  expect(requests[1]?.history).toEqual(expect.arrayContaining([
    expect.objectContaining({ role: "user", content: "Я люблю слушать музыку, тусить с друзьями и танцевать" }),
  ]));
  expect(requests[1]?.exclude_ids).toContain(EVENT_ID);
});

test("URL-предпросмотры загрузки, ошибки и таймаута не обращаются к API, Supabase или LLM", async ({ page }) => {
  const outbound: string[] = [];
  page.on("request", (request) => {
    const url = request.url();
    if (url.includes("/api/assistant/recommend") || url.includes("/auth/v1/") || url.includes("/rest/v1/")) outbound.push(url);
  });

  await page.goto("/assistant?demo=loading");
  await expect(page.getByRole("status")).toHaveText("Ради подбирает мероприятия…");
  await expect(page.getByRole("textbox", { name: "Куда пойдем?" })).toBeDisabled();
  await expect(page.locator("[data-demo-state='loading']")).toBeVisible();

  await page.goto("/assistant?demo=error");
  await expect(page.getByText("Ответ помощника не удалось проверить. Попробуйте запросить рекомендации ещё раз.")).toBeVisible();
  await page.getByRole("button", { name: "Повторить" }).click();
  await expect(page.locator("[data-demo-state='loading']")).toBeVisible();
  await expect(page.getByRole("status")).toHaveText("Ради подбирает мероприятия…");

  await page.goto("/assistant?demo=timeout");
  await expect(page.getByText("Помощник не ответил вовремя. Попробуйте отправить запрос ещё раз.")).toBeVisible();
  expect(outbound).toEqual([]);
});
