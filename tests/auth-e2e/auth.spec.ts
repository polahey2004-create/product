import { expect, test, type Page } from "@playwright/test";

const mailUrl = process.env.RADAR_AUTH_MAIL_URL;
const apiUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
let confirmationRequired = false;

function assertLocalEnvironment() {
  if (process.env.RADAR_AUTH_LOCAL_ONLY !== "1" || !mailUrl || !apiUrl || !publishableKey) {
    throw new Error("Auth e2e запускается только скриптом test:auth:e2e.");
  }
  const api = new URL(apiUrl);
  const mail = new URL(mailUrl);
  if (!["localhost", "127.0.0.1"].includes(api.hostname) || api.port !== "55321") {
    throw new Error("Auth e2e отклоняет нелокальный Supabase URL.");
  }
  if (!["localhost", "127.0.0.1"].includes(mail.hostname) || mail.port !== "55324") {
    throw new Error("Auth e2e отклоняет нелокальный почтовый сервис.");
  }
}

const routes = [
  "/welcome",
  "/login",
  "/register",
  "/confirm-email",
  "/forgot-password",
  "/reset-password",
];

function uniqueAccount() {
  const suffix = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`.slice(-10);
  return {
    username: `e2e_${suffix}`,
    email: `radar-${suffix}@example.invalid`,
    password: `RadarPass-${suffix}!`,
  };
}

function messageRecipients(message: Record<string, unknown>): string {
  return JSON.stringify(message.to ?? message.To ?? message.recipients ?? "").toLowerCase();
}

async function getMessages(email: string): Promise<Array<Record<string, unknown>>> {
  const base = mailUrl!;
  const mailboxResponse = await fetch(
    `${base}/api/v1/mailbox/${encodeURIComponent(email)}`,
  );
  if (mailboxResponse.ok) {
    const body = await mailboxResponse.json() as unknown;
    if (Array.isArray(body)) return body as Array<Record<string, unknown>>;
    if (body && typeof body === "object" && Array.isArray((body as { messages?: unknown }).messages)) {
      return (body as { messages: Array<Record<string, unknown>> }).messages;
    }
  }

  const mailpitResponse = await fetch(`${base}/api/v1/messages?limit=100`);
  if (mailpitResponse.ok) {
    const body = await mailpitResponse.json() as { messages?: Array<Record<string, unknown>> };
    return (body.messages ?? []).filter((item) => messageRecipients(item).includes(email.toLowerCase()));
  }
  return [];
}

async function waitForLink(
  email: string,
  page: Page,
  expectedPath: string,
  afterCount = 0,
  expectedType?: "signup" | "recovery",
) {
  let link = "";
  await expect.poll(async () => {
    const messages = await getMessages(email);
    if (messages.length <= afterCount) return false;
    for (const message of messages) {
      let text = [message.text, message.Text, message.html, message.HTML].filter(Boolean).join(" ");
      const id = message.id ?? message.ID;
      if (!text && id) {
        const endpoints = [
          `${mailUrl}/api/v1/mailbox/${encodeURIComponent(email)}/${encodeURIComponent(String(id))}`,
          `${mailUrl}/api/v1/message/${encodeURIComponent(String(id))}`,
        ];
        for (const endpoint of endpoints) {
          const response = await fetch(endpoint);
          if (response.ok) {
            const detail = await response.json() as Record<string, unknown>;
            text = [detail.text, detail.Text, detail.html, detail.HTML].filter(Boolean).join(" ");
            if (text) break;
          }
        }
      }
      const normalized = text.replaceAll("&amp;", "&");
      const candidates = normalized.match(/https?:\/\/[^\s"'<>]+/gu) ?? [];
      const match = candidates.find((candidate) => {
        if (!candidate.includes(expectedPath)) return false;
        if (!expectedType) return true;
        try {
          return new URL(candidate).searchParams.get("type") === expectedType;
        } catch {
          return false;
        }
      });
      if (match) {
        link = match;
        return true;
      }
    }
    return false;
  }, { timeout: 25_000, intervals: [250, 500, 1000] }).toBe(true);

  await page.goto(link);
}

async function registerAndConfirm(page: Page, account: ReturnType<typeof uniqueAccount>) {
  await page.goto("/register");
  await page.getByLabel("Имя пользователя").fill(account.username);
  await page.getByLabel("Электронная почта").fill(account.email);
  await page.getByLabel("Пароль", { exact: true }).fill(account.password);
  await page.getByLabel("Повторите пароль").fill(account.password);
  await page.getByRole("button", { name: "Зарегистрироваться" }).click();
  if (confirmationRequired) {
    await expect(page).toHaveURL(/\/confirm-email/);
    await waitForLink(account.email, page, "/auth/v1/verify", 0, "signup");
  }
  await expect(page).toHaveURL(/\/account/);
  await expect(page.getByRole("region", { name: "Профиль пользователя" })).toBeVisible();
  const chooseTheme = page.getByRole("button", { name: "Выбрать тему" });
  if (await chooseTheme.isVisible().catch(() => false)) {
    await chooseTheme.click();
    await expect(page).toHaveURL(/\/theme/);
    await page.getByRole("button", { name: "Подтвердить выбор" }).click();
    await page.goto("/account");
  }
  await expect(page.getByRole("region", { name: "Профиль пользователя" })).toBeVisible();
}

test.beforeAll(async () => {
  assertLocalEnvironment();
  const response = await fetch(new URL("/auth/v1/settings", apiUrl!), {
    headers: { apikey: publishableKey!, Authorization: `Bearer ${publishableKey}` },
  });
  if (!response.ok) throw new Error("Не удалось прочитать локальные настройки Auth.");
  const settings = await response.json() as { mailer_autoconfirm?: boolean };
  confirmationRequired = settings.mailer_autoconfirm === false;
});

test("экраны авторизации адаптивны на 375, 768 и 1440 px", async ({ page }) => {
  for (const width of [375, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    for (const route of routes) {
      await page.goto(route);
      await expect(page.locator(".auth-page")).toBeVisible();
      const metrics = await page.evaluate(() => ({
        viewport: document.documentElement.clientWidth,
        content: document.documentElement.scrollWidth,
        background: getComputedStyle(document.querySelector(".device-display")!).backgroundImage,
      }));
      expect(metrics.content, `${route} при ${width}px`).toBeLessThanOrEqual(metrics.viewport);
      expect(metrics.background).toContain("radar-background.png");
    }
  }
});

test("регистрация сохраняет одинаковые поля и показывает действия без прокрутки на дисплее 402 × 874", async ({ page }) => {
  await page.setViewportSize({ width: 402, height: 874 });
  await page.goto("/register");

  const layout = await page.evaluate(() => {
    const screen = document.querySelector(".device-screen")!;
    const controls = [...document.querySelectorAll<HTMLInputElement>(".auth-content--register .auth-input")]
      .map((input) => {
        const bounds = input.getBoundingClientRect();
        return { width: bounds.width, height: bounds.height };
      });
    const submit = document.querySelector<HTMLButtonElement>(".auth-content--register .auth-submit")!;
    const footer = document.querySelector<HTMLElement>(".auth-content--register .auth-footer")!;
    return {
      controls,
      submitBottom: submit.getBoundingClientRect().bottom,
      footerBottom: footer.getBoundingClientRect().bottom,
      viewportBottom: screen.getBoundingClientRect().bottom,
      scrollHeight: screen.scrollHeight,
      clientHeight: screen.clientHeight,
    };
  });

  expect(layout.controls).toHaveLength(4);
  expect(new Set(layout.controls.map(({ width }) => width)).size).toBe(1);
  expect(new Set(layout.controls.map(({ height }) => height)).size).toBe(1);
  expect(layout.controls[0].height).toBe(46);
  expect(layout.submitBottom).toBeLessThanOrEqual(layout.viewportBottom);
  expect(layout.footerBottom).toBeLessThanOrEqual(layout.viewportBottom);
  expect(layout.scrollHeight).toBeLessThanOrEqual(layout.clientHeight);
});

test("основной блок восстановления пароля поднят под статус-бар", async ({ page }) => {
  await page.setViewportSize({ width: 402, height: 874 });
  await page.goto("/forgot-password");
  const top = await page.locator(".auth-content--forgot").evaluate((element) => element.getBoundingClientRect().top);
  expect(top).toBeLessThan(210);
  await expect(page.getByRole("heading", { name: "Забыли пароль?" })).toBeVisible();
});

test("демо-состояние помечено и не создаёт сессию; пароль можно показать и скрыть", async ({ page }) => {
  await page.goto("/login?demo=success");
  await expect(page.getByRole("note")).toContainText("только визуальный пример");
  const password = page.getByLabel("Пароль", { exact: true });
  await password.fill("не настоящий пароль");
  await page.getByRole("button", { name: "Показать пароль" }).click();
  await expect(password).toHaveAttribute("type", "text");
  await page.getByRole("button", { name: "Скрыть пароль" }).click();
  await expect(password).toHaveAttribute("type", "password");
  const authItems = await page.evaluate(() => Object.keys(localStorage).filter((key) => key.includes("auth-token")));
  expect(authItems).toEqual([]);
});

test("оболочка не закрывает экран входа и демонстрационный вход безопасно отключён по умолчанию", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1100 });
  await page.goto("/login");

  await expect(page.locator(".device-frame-artwork")).toBeVisible();
  await expect(page.locator(".device-status")).toBeVisible();
  await expect(page.locator(".device-status__island")).toBeVisible();
  await expect(page.getByRole("link", { name: "Радар — на заставку" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Демонстрационный вход" })).toBeVisible();

  const shellHitTest = await page.locator(".auth-brand").evaluate((brand) => {
    const bounds = brand.getBoundingClientRect();
    const hit = document.elementFromPoint(bounds.left + bounds.width / 2, bounds.top + bounds.height / 2);
    return {
      targetIsAppContent: Boolean(hit?.closest(".auth-brand")),
      artworkPointerEvents: getComputedStyle(document.querySelector(".device-frame-artwork")!).pointerEvents,
      hasMetalOverlayRect: Boolean(document.querySelector('.device-frame-artwork rect[fill="url(#deviceTitanium)"]')),
    };
  });
  expect(shellHitTest).toEqual({
    targetIsAppContent: true,
    artworkPointerEvents: "none",
    hasMetalOverlayRect: false,
  });

  await page.getByRole("button", { name: "Автор" }).click();
  await expect(page.getByText("Демонстрационный вход сейчас недоступен.", { exact: false })).toBeVisible();
  const authItems = await page.evaluate(() => Object.keys(localStorage).filter((key) => key.includes("auth-token")));
  expect(authItems).toEqual([]);
});

test("регистрация, роль профиля, выход и повторный вход работают через Supabase", async ({ page }) => {
  const account = uniqueAccount();
  await registerAndConfirm(page, account);
  await expect(page.getByRole("region", { name: "Профиль пользователя" })).toBeVisible();

  await page.getByRole("button", { name: "Выйти", exact: true }).click();
  await expect(page).toHaveURL(/\/login/);
  await page.getByLabel("Электронная почта").fill(account.email);
  await page.getByLabel("Пароль", { exact: true }).fill(account.password);
  await page.getByRole("button", { name: "Войти" }).click();
  await expect(page).toHaveURL(/\/account/);
  await expect(page.getByRole("region", { name: "Профиль пользователя" })).toBeVisible();
});

test("повторная отправка письма использует Supabase Auth и не раскрывает состояние аккаунта", async ({ page }) => {
  const account = uniqueAccount();
  await page.goto("/register");
  await page.getByLabel("Имя пользователя").fill(account.username);
  await page.getByLabel("Электронная почта").fill(account.email);
  await page.getByLabel("Пароль", { exact: true }).fill(account.password);
  await page.getByLabel("Повторите пароль").fill(account.password);
  await page.getByRole("button", { name: "Зарегистрироваться" }).click();
  if (confirmationRequired) {
    await expect(page).toHaveURL(/\/confirm-email/);
    await expect.poll(async () => (await getMessages(account.email)).length, { timeout: 25_000 }).toBeGreaterThan(0);
  } else {
    await expect(page).toHaveURL(/\/account/);
    await page.getByRole("button", { name: "Выйти", exact: true }).click();
    await expect(page).toHaveURL(/\/login/);
    await page.goto(`/confirm-email?email=${encodeURIComponent(account.email)}`);
  }
  const initialCount = (await getMessages(account.email)).length;
  await page.waitForTimeout(1_100);
  await page.getByRole("button", { name: "Отправить повторно" }).click();
  if (confirmationRequired) {
    await expect(page.getByText(/Если для этого адреса доступно подтверждение/)).toBeVisible();
    await expect.poll(async () => (await getMessages(account.email)).length, { timeout: 25_000 }).toBeGreaterThan(initialCount);
  } else {
    await expect(page.getByRole("status")).toContainText("Если для этого адреса доступно подтверждение");
    await expect.poll(async () => (await getMessages(account.email)).length).toBe(initialCount);
  }
});

test("восстановление пароля по email позволяет задать новый пароль и войти", async ({ page }) => {
  const account = uniqueAccount();
  await registerAndConfirm(page, account);
  await page.getByRole("button", { name: "Выйти", exact: true }).click();
  await page.goto("/forgot-password");
  await page.getByLabel("Электронная почта").fill(account.email);
  await page.getByRole("button", { name: "Отправить ссылку" }).click();
  await expect(page.getByText(/Если аккаунт с таким адресом существует/)).toBeVisible();
  await waitForLink(account.email, page, "/auth/v1/verify", 0, "recovery");
  await expect(page).toHaveURL(/\/reset-password/);

  const nextPassword = `${account.password}new`;
  await page.getByLabel("Новый пароль").fill(nextPassword);
  await page.getByLabel("Повторите пароль").fill(nextPassword);
  await page.getByRole("button", { name: "Сохранить пароль" }).click();
  await expect(page).toHaveURL(/\/login\?password=updated/);
  await page.getByLabel("Электронная почта").fill(account.email);
  await page.getByLabel("Пароль", { exact: true }).fill(nextPassword);
  await page.getByRole("button", { name: "Войти" }).click();
  await expect(page).toHaveURL(/\/account/);
});
