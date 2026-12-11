import { randomBytes, randomUUID } from "node:crypto";
import { execFileSync } from "node:child_process";
import { createClient } from "@supabase/supabase-js";

function parseLocalSupabaseEnvironment(output) {
  const values = {};

  for (const line of output.split(/\r?\n/)) {
    const match = line.match(/^(?:export\s+)?([A-Z0-9_]+)=(.*)$/);
    if (!match) continue;

    let value = match[2].trim();
    if (value.startsWith('"') && value.endsWith('"')) {
      value = JSON.parse(value);
    } else if (value.startsWith("'") && value.endsWith("'")) {
      value = value.slice(1, -1);
    }
    values[match[1]] = value;
  }

  const url = values.API_URL ?? values.SUPABASE_URL;
  const anonKey = values.ANON_KEY ?? values.PUBLISHABLE_KEY;
  const serviceRoleKey = values.SERVICE_ROLE_KEY;

  if (!url || !anonKey || !serviceRoleKey) {
    throw new Error(
      "Supabase CLI не вернул локальные API URL и ключи. Проверьте, что локальный стек запущен.",
    );
  }

  const hostname = new URL(url).hostname;
  if (hostname !== "localhost" && hostname !== "127.0.0.1") {
    throw new Error(
      "Проверка остановлена: CLI вернул адрес вне localhost. Облачный проект не используется.",
    );
  }

  return { url, anonKey, serviceRoleKey };
}

function createLocalClient(url, key) {
  return createClient(url, key, {
    auth: {
      autoRefreshToken: false,
      detectSessionInUrl: false,
      persistSession: false,
    },
  });
}

function ensure(condition, message) {
  if (!condition) throw new Error(message);
}

async function createTestAccount(admin, url, anonKey, label, suffix) {
  const username = `kt3_${label}_${suffix}`;
  const email = `${username}@example.invalid`;
  const password = `${randomBytes(24).toString("base64url")}A1!`;
  const { data, error } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { username },
  });

  if (error || !data.user) {
    throw new Error(`Не удалось создать локального тестового пользователя (${label}).`);
  }

  try {
    const client = createLocalClient(url, anonKey);
    const signIn = await client.auth.signInWithPassword({ email, password });
    if (signIn.error || !signIn.data.session) {
      throw new Error(`Не удалось войти под локальным тестовым пользователем (${label}).`);
    }

    return { id: data.user.id, client };
  } catch (signInError) {
    await admin.auth.admin.deleteUser(data.user.id);
    throw signInError;
  }
}

async function createInvitation(client, title, maxParticipants) {
  const { data, error } = await client
    .from("invitations")
    .insert({
      title,
      description: null,
      category: "Тестовая категория",
      event_at: "2099-12-11T18:00:00.000Z",
      location: "Вымышленная тестовая точка",
      max_participants: maxParticipants,
      status: "published",
    })
    .select("id")
    .single();

  if (error || !data?.id) {
    throw new Error("Не удалось создать локальное тестовое приглашение.");
  }

  return data.id;
}

async function readInvitationFromFeed(client, invitationId) {
  const { data, error } = await client.rpc("get_invitation_feed");
  if (error || !data) {
    throw new Error("Не удалось прочитать локальную публичную выдачу.");
  }

  return data.find((invitation) => invitation.invitation_id === invitationId);
}

async function main() {
  let localEnvironment;
  try {
    localEnvironment = parseLocalSupabaseEnvironment(
      execFileSync("npx", ["--no-install", "supabase", "status", "-o", "env"], {
        encoding: "utf8",
        stdio: ["ignore", "pipe", "pipe"],
      }),
    );
  } catch (error) {
    if (error instanceof Error && error.message.startsWith("Supabase CLI")) {
      throw error;
    }
    throw new Error(
      "Не удалось получить локальный статус Supabase через npx. Проверьте CLI и выполните supabase start.",
    );
  }

  const { url, anonKey, serviceRoleKey } = localEnvironment;
  const admin = createLocalClient(url, serviceRoleKey);
  const suffix = randomUUID().replaceAll("-", "").slice(0, 8);
  const accounts = [];

  try {
    const owner = await createTestAccount(admin, url, anonKey, "owner", suffix);
    accounts.push(owner);
    const first = await createTestAccount(admin, url, anonKey, "first", suffix);
    accounts.push(first);
    const second = await createTestAccount(admin, url, anonKey, "second", suffix);
    accounts.push(second);

    const ownInvitationId = await createInvitation(
      owner.client,
      "Параллельная проверка последнего места",
      1,
    );

    const selfJoin = await owner.client.rpc("join_invitation", {
      p_invitation_id: ownInvitationId,
    });
    ensure(
      selfJoin.error?.code === "23514",
      "Автор смог записаться на собственное приглашение.",
    );

    const lastSeatResults = await Promise.all([
      first.client.rpc("join_invitation", { p_invitation_id: ownInvitationId }),
      second.client.rpc("join_invitation", { p_invitation_id: ownInvitationId }),
    ]);
    const lastSeatSuccesses = lastSeatResults.filter(({ error }) => !error).length;
    ensure(
      lastSeatSuccesses === 1,
      `Для последнего места ожидалась одна успешная запись, получено: ${lastSeatSuccesses}.`,
    );

    const fullInvitation = await readInvitationFromFeed(owner.client, ownInvitationId);
    ensure(
      fullInvitation?.participant_count === 1 &&
        fullInvitation.participant_count <= fullInvitation.max_participants,
      "Счётчик участников превысил лимит или не обновился.",
    );

    const changingInvitationId = await createInvitation(
      owner.client,
      "Параллельная проверка изменения лимита",
      2,
    );
    const initialJoin = await first.client.rpc("join_invitation", {
      p_invitation_id: changingInvitationId,
    });
    ensure(!initialJoin.error, "Не удалось подготовить запись перед сменой лимита.");

    const [concurrentJoin, concurrentLimitChange] = await Promise.all([
      second.client.rpc("join_invitation", { p_invitation_id: changingInvitationId }),
      owner.client
        .from("invitations")
        .update({ max_participants: 1 })
        .eq("id", changingInvitationId)
        .select("id")
        .single(),
    ]);

    ensure(
      Boolean(concurrentJoin.error) !== Boolean(concurrentLimitChange.error),
      "При одновременной записи и снижении лимита ожидалось ровно одно успешное изменение.",
    );

    const changedInvitation = await readInvitationFromFeed(
      owner.client,
      changingInvitationId,
    );
    ensure(
      changedInvitation &&
        changedInvitation.participant_count <= changedInvitation.max_participants,
      "Одновременная запись и изменение лимита нарушили вместимость приглашения.",
    );

    console.log(
      "Локальная проверка пройдена: автор не записался; последнее место занял ровно один пользователь; параллельная запись и изменение лимита не превысили вместимость.",
    );
  } finally {
    await Promise.allSettled(
      accounts.map(({ id }) => admin.auth.admin.deleteUser(id)),
    );
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : "Проверка не пройдена.");
  process.exitCode = 1;
});
