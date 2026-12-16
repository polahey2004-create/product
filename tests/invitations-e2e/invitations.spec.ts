import { expect, test, type Page } from "@playwright/test";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

type TestAccount = { email: string; password: string };

const apiUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const owner: TestAccount = {
  email: process.env.RADAR_INVITATIONS_OWNER_EMAIL ?? "",
  password: process.env.RADAR_INVITATIONS_OWNER_PASSWORD ?? "",
};
const attendee: TestAccount = {
  email: process.env.RADAR_INVITATIONS_ATTENDEE_EMAIL ?? "",
  password: process.env.RADAR_INVITATIONS_ATTENDEE_PASSWORD ?? "",
};
const moderator: TestAccount = {
  email: process.env.RADAR_INVITATIONS_MODERATOR_EMAIL ?? "",
  password: process.env.RADAR_INVITATIONS_MODERATOR_PASSWORD ?? "",
};

function assertLocalEnvironment() {
  if (process.env.RADAR_INVITATIONS_LOCAL_ONLY !== "1" || !apiUrl || !publishableKey || !owner.email || !owner.password || !attendee.email || !attendee.password || !moderator.email || !moderator.password) {
    throw new Error("Проверки приглашений запускаются только локальным изолированным тестовым скриптом.");
  }
  const parsed = new URL(apiUrl);
  if (!["localhost", "127.0.0.1"].includes(parsed.hostname) || parsed.port !== "55321") {
    throw new Error("Тест приглашений отклонил API, который не является локальным radar-kt3-fulltest на порту 55321.");
  }
}

function client(): SupabaseClient {
  assertLocalEnvironment();
  return createClient(apiUrl!, publishableKey!, {
    auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
  });
}

async function signIn(page: Page, account: TestAccount) {
  await page.goto("/login");
  await page.getByLabel("Электронная почта").fill(account.email);
  await page.getByLabel("Пароль", { exact: true }).fill(account.password);
  await page.getByRole("button", { name: "Войти" }).click();
  await expect(page).toHaveURL(/\/account/);
  await expect(page.getByRole("region", { name: "Профиль пользователя" })).toBeVisible();
  const chooseTheme = page.getByRole("button", { name: "Выбрать тему" });
  if (await chooseTheme.isVisible().catch(() => false)) {
    await chooseTheme.click();
    await expect(page).toHaveURL(/\/theme/);
    await page.getByRole("button", { name: "Подтвердить выбор" }).click();
    await page.goto("/account");
  }
}

async function signInApi(account: TestAccount) {
  const supabase = client();
  const { data, error } = await supabase.auth.signInWithPassword(account);
  if (error || !data.user) throw new Error("Не удалось войти тестовой учётной записью в локальный Auth.");
  return { supabase, user: data.user };
}

function uniqueTitle(prefix = "Тестовая встреча") {
  return `${prefix} ${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}

function futureDateTimeLocal() {
  const future = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Moscow",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(future);
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  return `${values.year}-${values.month}-${values.day}T${values.hour}:${values.minute}`;
}

async function setEventDateTime(page: Page, value: string) {
  const [date, time] = value.split("T");
  const monthKey = date.slice(0, 7);
  const day = String(Number(date.slice(8)));
  await page.getByRole("button", { name: "Указать дату" }).click();
  const month = page.locator(`.event-date-time-picker__month[data-month="${monthKey}"]`);
  await month.scrollIntoViewIfNeeded();
  await month.getByRole("button", { name: new RegExp(`^${day}\\s`) }).click();
  await page.getByRole("tab", { name: "Время" }).click();
  const [hour, minute] = time.split(":");
  await page.getByRole("listbox", { name: "Часы" }).getByRole("option", { name: hour, exact: true }).click();
  await page.getByRole("listbox", { name: "Минуты" }).getByRole("option", { name: minute, exact: true }).click();
  await page.getByRole("button", { name: "Готово" }).click();
}

async function setParticipantCapacity(page: Page, capacity: number) {
  const group = page.getByRole("group", { name: "Участники *" });
  for (let count = 1; count < capacity; count += 1) {
    await group.getByRole("button", { name: "Увеличить число участников" }).click();
  }
}

async function createPublished(supabase: SupabaseClient, title: string, capacity = 2) {
  const { data, error } = await supabase
    .from("invitations")
    .insert({
      title,
      description: "Вымышленное описание для локальной проверки.",
      category: "Локальная тестовая категория",
      event_at: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
      location: "Вымышленная тестовая точка",
      max_participants: capacity,
      status: "published",
    })
    .select("id")
    .single();
  if (error || !data) throw new Error("Не удалось создать фикстуру в локальной базе.");
  return data.id as string;
}

test.beforeAll(async () => {
  assertLocalEnvironment();
  const [auth, rest] = await Promise.all([
    fetch(new URL("/auth/v1/health", apiUrl!), { signal: AbortSignal.timeout(5_000) }),
    fetch(new URL("/rest/v1/", apiUrl!), { headers: { apikey: publishableKey! }, signal: AbortSignal.timeout(5_000) }),
  ]);
  if (!auth.ok || !rest.ok) throw new Error("Локальные Auth или PostgREST недоступны.");
});

test("пользователь создаёт, открывает, изменяет и удаляет своё приглашение через интерфейс", async ({ page }) => {
  const { supabase: ownerClient } = await signInApi(owner);
  await signIn(page, owner);
  await page.goto("/invitations/new");

  const originalTitle = uniqueTitle();
  await page.getByLabel("Название мероприятия *").fill(originalTitle);
  await page.getByLabel("Категория *").fill("Тестовая категория");
  await setEventDateTime(page, futureDateTimeLocal());
  await page.getByLabel("Место встречи *").fill("Вымышленная точка тестирования");
  await setParticipantCapacity(page, 2);
  await page.getByLabel("Описание").fill("Описание создано тестом локального стека.");
  await page.getByRole("button", { name: "Опубликовать" }).click();
  await expect(page).toHaveURL(/\/invitations\/[0-9a-f-]+\?saved=1/);
  await expect(page.getByRole("heading", { name: originalTitle })).toBeVisible();
  await expect(page.getByRole("status")).toContainText("Приглашение сохранено");

  await page.getByRole("link", { name: "Редактировать" }).click();
  const updatedTitle = `${originalTitle} обновлено`;
  await page.getByLabel("Название мероприятия *").fill(updatedTitle);
  await page.getByRole("button", { name: "Сохранить изменения" }).click();
  await expect(page.getByRole("heading", { name: updatedTitle })).toBeVisible();

  page.once("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "Удалить" }).click();
  await expect(page).toHaveURL(/\/account\?deleted=1/);
  await expect(page.locator(".radar-inline-message--success")).toContainText("Приглашение удалено");
});

test("участие проходит ключевой сценарий и сохраняется после перезагрузки", async ({ page }) => {
  const { supabase: ownerClient } = await signInApi(owner);
  const title = uniqueTitle("Участие локальный тест");
  await signIn(page, owner);
  await page.goto("/invitations/new");
  await page.getByLabel("Название мероприятия *").fill(title);
  await page.getByLabel("Категория *").fill("Локальная тестовая категория");
  await setEventDateTime(page, futureDateTimeLocal());
  await page.getByLabel("Место встречи *").fill("Вымышленная тестовая точка");
  await setParticipantCapacity(page, 2);
  await page.getByLabel("Описание").fill("Вымышленное описание для проверки участия.");
  await page.getByRole("button", { name: "Опубликовать" }).click();
  await expect(page).toHaveURL(/\/invitations\/[0-9a-f-]+\?saved=1/);
  const invitationId = page.url().match(/\/invitations\/([0-9a-f-]+)\?/)?.[1];
  expect(invitationId).toBeTruthy();

  await signIn(page, attendee);
  await page.goto("/");
  const search = page.getByRole("searchbox", { name: "Поиск по названию или категории" });
  await search.fill("запрос без совпадений в локальном форуме");
  await expect(page.getByRole("heading", { name: "Ничего не найдено" })).toBeVisible();
  await search.fill("");

  await search.fill(title);
  let card = page.getByRole("article").filter({ has: page.getByRole("heading", { name: title }) });
  await expect(card).toBeVisible();
  await expect(card.getByText("0/2")).toBeVisible();
  await card.getByRole("button", { name: `Присоединиться: ${title}` }).click();
  await expect(card.getByText("1/2")).toBeVisible();
  const cardCancel = card.getByRole("button", { name: `Отменить участие: ${title}` });
  await expect(cardCancel).toHaveText("Не пойду");
  await expect(cardCancel).toBeEnabled();

  await search.fill("нет совпадений для локального теста");
  await expect(page.getByRole("heading", { name: "Ничего не найдено" })).toBeVisible();
  await search.fill(title);
  await expect(card.getByText("1/2")).toBeVisible();
  await page.getByRole("button", { name: "Очистить поиск" }).click();
  await expect(page.getByRole("article").filter({ has: page.getByRole("heading", { name: title }) }).getByText("1/2")).toBeVisible();

  await page.reload();
  const reloadedSearch = page.getByRole("searchbox", { name: "Поиск по названию или категории" });
  await reloadedSearch.fill(title);
  card = page.getByRole("article").filter({ has: page.getByRole("heading", { name: title }) });
  await expect(card.getByText("1/2")).toBeVisible();
  await expect(card.getByRole("button", { name: `Отменить участие: ${title}` })).toBeEnabled();

  await page.goto("/account");
  await page.getByRole("button", { name: "Участвую" }).click();
  let participationRow = page.locator(".account-event-entry").filter({ hasText: title });
  await expect(participationRow.getByRole("button", { name: `Отменить участие: ${title}` })).toBeVisible();
  await page.reload();
  await page.getByRole("button", { name: "Участвую" }).click();
  participationRow = page.locator(".account-event-entry").filter({ hasText: title });
  await expect(participationRow.getByRole("button", { name: `Отменить участие: ${title}` })).toBeVisible();

  await page.goto("/");
  const forumSearch = page.getByRole("searchbox", { name: "Поиск по названию или категории" });
  await forumSearch.fill(title);
  card = page.getByRole("article").filter({ has: page.getByRole("heading", { name: title }) });
  await card.getByRole("button", { name: `Отменить участие: ${title}` }).click();
  await expect(card.getByText("0/2")).toBeVisible();
  await page.goto("/account");
  await page.getByRole("button", { name: "Участвую" }).click();
  await expect(page.getByText("Пока нет участий")).toBeVisible();
  await page.reload();
  await page.getByRole("button", { name: "Участвую" }).click();
  await expect(page.getByText("Пока нет участий")).toBeVisible();

  await page.goto(`/invitations/${invitationId}`);
  const detailFacts = page.locator(".radar-detail__facts");
  await expect(detailFacts).toContainText("0 / 2");
  await page.getByRole("button", { name: "Пойду!" }).click();
  await expect(detailFacts).toContainText("1 / 2");
  const detailCancel = page.getByRole("button", { name: "Не пойду" });
  await expect(detailCancel).toBeEnabled();
  await detailCancel.click();
  await expect(detailFacts).toContainText("0 / 2");
  await page.goto("/account");
  await page.getByRole("button", { name: "Участвую" }).click();
  await expect(page.getByText("Пока нет участий")).toBeVisible();

  const { data: feed, error } = await ownerClient.rpc("get_invitation_feed");
  if (error) throw new Error("Не удалось проверить локальный счётчик после отмены.");
  expect((feed as Array<{ invitation_id: string; participant_count: number }>).find((row) => row.invitation_id === invitationId)?.participant_count).toBe(0);
});

test("избранное сохраняется отдельно для аккаунта и не зависит от форума или участия", async ({ page }) => {
  const { supabase: ownerClient } = await signInApi(owner);
  const { supabase: attendeeClient } = await signInApi(attendee);
  const title = uniqueTitle("Избранное локальный тест");
  const invitationId = await createPublished(ownerClient, title, 2);

  await signIn(page, attendee);
  await page.goto("/");
  const search = page.getByRole("searchbox", { name: "Поиск по названию или категории" });
  await search.fill(title);
  const card = page.getByRole("article").filter({ has: page.getByRole("heading", { name: title }) });
  const saveButton = card.getByRole("button", { name: `Добавить в избранное: ${title}` });
  await expect(saveButton).toBeVisible();
  await saveButton.evaluate((button: HTMLButtonElement) => {
    button.click();
    button.click();
    button.click();
  });
  const removeButton = card.getByRole("button", { name: `Убрать из избранного: ${title}` });
  await expect(removeButton).toHaveAttribute("aria-pressed", "true");

  const saved = await attendeeClient.from("favorites").select("invitation_id", { count: "exact" }).eq("invitation_id", invitationId);
  expect(saved.error).toBeNull();
  expect(saved.count).toBe(1);
  const participation = await attendeeClient.from("participations").select("invitation_id", { count: "exact" }).eq("invitation_id", invitationId);
  expect(participation.error).toBeNull();
  expect(participation.count).toBe(0);

  await search.fill("запрос без совпадений для избранного");
  await expect(page.getByRole("heading", { name: "Ничего не найдено" })).toBeVisible();
  await page.goto("/favorites");
  const favoriteCard = page.getByRole("article").filter({ has: page.getByRole("heading", { name: title }) });
  await expect(favoriteCard).toBeVisible();
  await page.reload();
  await expect(page.getByRole("article").filter({ has: page.getByRole("heading", { name: title }) })).toBeVisible();

  await page.goto("/account");
  await page.getByRole("button", { name: "Выйти" }).click();
  await expect(page).toHaveURL(/\/login/);
  await signIn(page, owner);
  await page.goto("/favorites");
  await expect(page.getByText("Пока ничего нет")).toBeVisible();

  await page.goto("/account");
  await page.getByRole("button", { name: "Выйти" }).click();
  await expect(page).toHaveURL(/\/login/);
  await signIn(page, attendee);
  await page.goto("/favorites");
  const persistedCard = page.getByRole("article").filter({ has: page.getByRole("heading", { name: title }) });
  await expect(persistedCard).toBeVisible();
  await persistedCard.getByRole("button", { name: `Убрать из избранного: ${title}` }).click();
  await expect(page.getByText("Пока ничего нет")).toBeVisible();

  const removed = await attendeeClient.from("favorites").select("invitation_id", { count: "exact" }).eq("invitation_id", invitationId);
  expect(removed.error).toBeNull();
  expect(removed.count).toBe(0);
  const noParticipation = await attendeeClient.from("participations").select("invitation_id", { count: "exact" }).eq("invitation_id", invitationId);
  expect(noParticipation.error).toBeNull();
  expect(noParticipation.count).toBe(0);
  const deletedInvitation = await ownerClient.from("invitations").delete().eq("id", invitationId);
  expect(deletedInvitation.error).toBeNull();

  const cascadeTitle = uniqueTitle("Каскад избранного локальный тест");
  const cascadeInvitationId = await createPublished(ownerClient, cascadeTitle, 2);
  const savedForCascade = await attendeeClient.from("favorites").insert({ invitation_id: cascadeInvitationId });
  expect(savedForCascade.error).toBeNull();
  const cascadeDelete = await ownerClient.from("invitations").delete().eq("id", cascadeInvitationId);
  expect(cascadeDelete.error).toBeNull();
  const favoriteAfterCascade = await attendeeClient
    .from("favorites")
    .select("invitation_id", { count: "exact" })
    .eq("invitation_id", cascadeInvitationId);
  expect(favoriteAfterCascade.error).toBeNull();
  expect(favoriteAfterCascade.count).toBe(0);
});

test("автор своей карточки не получает действие участия", async ({ page }) => {
  const { supabase: ownerClient } = await signInApi(owner);
  const title = uniqueTitle("Своё приглашение локальный тест");
  const invitationId = await createPublished(ownerClient, title, 2);

  const ownerJoin = await ownerClient.rpc("join_invitation", { p_invitation_id: invitationId });
  expect(ownerJoin.error?.code).toBe("23514");
  expect(ownerJoin.error?.message).toContain("Автор приглашения не может записаться на своё мероприятие");

  await signIn(page, owner);
  await page.goto("/");
  await page.getByRole("searchbox", { name: "Поиск по названию или категории" }).fill(title);
  const card = page.getByRole("article").filter({ has: page.getByRole("heading", { name: title }) });
  await expect(card).toBeVisible();
  await expect(card.getByRole("button", { name: /^Присоединиться:/ })).toHaveCount(0);
});

test("после заполнения мест запись отклоняется БД, кнопка показывает «Мест нет»", async ({ page }) => {
  const { supabase: ownerClient } = await signInApi(owner);
  const { supabase: moderatorClient } = await signInApi(moderator);
  const title = uniqueTitle("Полное приглашение локальный тест");
  const invitationId = await createPublished(ownerClient, title, 1);

  await signIn(page, attendee);
  await page.goto("/");
  await page.getByRole("searchbox", { name: "Поиск по названию или категории" }).fill(title);
  const attendeeCard = page.getByRole("article").filter({ has: page.getByRole("heading", { name: title }) });
  await expect(attendeeCard.getByText("0/1")).toBeVisible();
  await attendeeCard.getByRole("button", { name: `Присоединиться: ${title}` }).click();
  await expect(attendeeCard.getByText("1/1")).toBeVisible();

  await signIn(page, moderator);
  await page.goto("/");
  await page.getByRole("searchbox", { name: "Поиск по названию или категории" }).fill(title);
  const fullCard = page.getByRole("article").filter({ has: page.getByRole("heading", { name: title }) });
  await expect(fullCard.getByText("1/1")).toBeVisible();
  const noSeats = fullCard.getByRole("button", { name: `Присоединиться: ${title}` });
  await expect(noSeats).toHaveText("Мест нет");
  await expect(noSeats).toBeDisabled();

  const rejectedJoin = await moderatorClient.rpc("join_invitation", { p_invitation_id: invitationId });
  expect(rejectedJoin.error?.code).toBe("23514");
  expect(rejectedJoin.error?.message).toContain("Свободных мест больше нет");
  const { data: feed, error } = await ownerClient.rpc("get_invitation_feed");
  if (error) throw new Error("Не удалось проверить вместимость локального приглашения.");
  expect((feed as Array<{ invitation_id: string; participant_count: number }>).find((row) => row.invitation_id === invitationId)?.participant_count).toBe(1);
});

test("клиент показывает понятную серверную ошибку, а локальная БД отклоняет некорректные данные", async ({ page }) => {
  const { supabase } = await signInApi(owner);
  const invalid = await supabase.from("invitations").insert({
    title: "   ",
    category: "Тестовая категория",
    event_at: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
    location: "Вымышленная тестовая точка",
    max_participants: 1,
    status: "published",
  });
  expect(invalid.error?.code).toBe("23514");

  await signIn(page, owner);
  await page.goto("/invitations/new");
  const title = uniqueTitle("Ошибка сервера локальный тест");
  await page.getByLabel("Название мероприятия *").fill(title);
  await page.getByLabel("Категория *").fill("Тестовая категория");
  await setEventDateTime(page, futureDateTimeLocal());
  await page.getByLabel("Место встречи *").fill("Вымышленная точка тестирования");

  const localOrigin = new URL(apiUrl!).origin;
  await page.route("**/rest/v1/invitations**", async (route) => {
    const requestUrl = new URL(route.request().url());
    if (requestUrl.origin !== localOrigin) throw new Error("Браузерный тест отклонил нелокальный запрос.");
    if (route.request().method() === "POST") {
      await route.fulfill({ status: 503, contentType: "application/json", body: JSON.stringify({ code: "500", message: "temporary local test error" }) });
      return;
    }
    await route.continue();
  });
  await page.getByRole("button", { name: "Опубликовать" }).click();
  await expect(page.locator(".radar-inline-message--error")).toContainText("Не удалось сохранить приглашение");
});

test("RLS защищает чужие записи; модератор удаляет только опубликованное через UI/API", async ({ page }) => {
  const { supabase: ownerClient, user: ownerUser } = await signInApi(owner);
  const { supabase: attendeeClient, user: attendeeUser } = await signInApi(attendee);
  const { supabase: moderatorClient, user: moderatorUser } = await signInApi(moderator);

  const foreignPublished = await createPublished(ownerClient, uniqueTitle("Чужая публикация"));
  const { data: foreignDraft, error: foreignDraftError } = await ownerClient
    .from("invitations")
    .insert({ title: uniqueTitle("Чужой черновик"), category: "Тестовая категория", event_at: new Date(Date.now() + 40 * 86_400_000).toISOString(), location: "Вымышленная точка", max_participants: 2, status: "draft" })
    .select("id")
    .single();
  if (foreignDraftError || !foreignDraft) throw new Error("Не удалось создать второй черновик локального теста.");

  const otherEdit = await attendeeClient.from("invitations").update({ title: uniqueTitle("Запрещённое изменение") }).eq("id", foreignPublished).select("id").maybeSingle();
  expect(otherEdit.error).toBeNull();
  expect(otherEdit.data).toBeNull();
  const otherDelete = await attendeeClient.from("invitations").delete().eq("id", foreignPublished).select("id").maybeSingle();
  expect(otherDelete.error).toBeNull();
  expect(otherDelete.data).toBeNull();
  const otherDraftRead = await attendeeClient.from("invitations").select("id").eq("id", foreignDraft.id).maybeSingle();
  expect(otherDraftRead.error).toBeNull();
  expect(otherDraftRead.data).toBeNull();
  const roleSpoof = await attendeeClient.from("profiles").update({ role: "moderator" }).eq("id", attendeeUser.id).select("id").maybeSingle();
  expect(roleSpoof.error).toBeTruthy();

  const idSpoof = await attendeeClient.from("invitations").insert({
    title: uniqueTitle("Попытка сменить автора"), category: "Тестовая категория", event_at: new Date(Date.now() + 40 * 86_400_000).toISOString(), location: "Вымышленная точка", max_participants: 2, status: "published", author_id: ownerUser.id,
  });
  expect(idSpoof.error?.code).toBe("42501");
  const directParticipationInsert = await attendeeClient.from("participations").insert({ user_id: ownerUser.id, invitation_id: foreignPublished });
  expect(directParticipationInsert.error?.code).toBe("42501");

  const ownerJoin = await ownerClient.rpc("join_invitation", { p_invitation_id: foreignPublished });
  expect(ownerJoin.error?.code).toBe("23514");
  const moderatorUpdate = await moderatorClient.from("invitations").update({ title: uniqueTitle("Запрещённое действие модератора") }).eq("id", foreignPublished).select("id").maybeSingle();
  expect(moderatorUpdate.error).toBeNull();
  expect(moderatorUpdate.data).toBeNull();
  const moderatorDraftRead = await moderatorClient.from("invitations").select("id").eq("id", foreignDraft.id).maybeSingle();
  expect(moderatorDraftRead.error).toBeNull();
  expect(moderatorDraftRead.data).toBeNull();

  await signIn(page, moderator);
  await page.goto(`/invitations/${foreignPublished}`);
  await expect(page.getByRole("button", { name: "Удалить" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Редактировать" })).toHaveCount(0);
  page.once("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "Удалить" }).click();
  await expect(page).toHaveURL(/\/account\?deleted=1/);
  await expect(page.locator(".radar-inline-message--success")).toContainText("Приглашение удалено");
  const deletedPublication = await ownerClient.from("invitations").select("id").eq("id", foreignPublished).maybeSingle();
  expect(deletedPublication.error).toBeNull();
  expect(deletedPublication.data).toBeNull();

  const { data: moderatorDraft, error: moderatorDraftError } = await moderatorClient
    .from("invitations")
    .insert({ title: uniqueTitle("Черновик модератора"), category: "Тестовая категория", event_at: new Date(Date.now() + 40 * 86_400_000).toISOString(), location: "Вымышленная точка", max_participants: 2, status: "draft" })
    .select("id")
    .single();
  if (moderatorDraftError || !moderatorDraft) throw new Error("Не удалось создать собственный черновик тестового модератора.");

  const ownEdit = await moderatorClient.from("invitations").update({ title: uniqueTitle("Черновик модератора обновлён") }).eq("id", moderatorDraft.id).select("id").maybeSingle();
  expect(ownEdit.error).toBeNull();
  expect(ownEdit.data?.id).toBe(moderatorDraft.id);
  const ownDelete = await moderatorClient.from("invitations").delete().eq("id", moderatorDraft.id).select("id").maybeSingle();
  expect(ownDelete.error).toBeNull();
  expect(ownDelete.data?.id).toBe(moderatorDraft.id);
  expect(moderatorUser.id).toBeTruthy();
});
