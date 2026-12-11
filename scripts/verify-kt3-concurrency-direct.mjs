import { randomBytes, randomUUID } from "node:crypto";
import { execFileSync, spawn } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const configPath = fileURLToPath(new URL("../supabase/config.jsonc", import.meta.url));
const config = readFileSync(configPath, "utf8");
const projectId = config.match(/"project_id"\s*:\s*"([a-z0-9_-]+)"/i)?.[1];

if (!projectId) {
  throw new Error("Не удалось определить project_id локального Supabase.");
}

function resolveDockerBinary() {
  if (process.env.DOCKER_BIN) return process.env.DOCKER_BIN;

  try {
    execFileSync("docker", ["--version"], { stdio: "ignore" });
    return "docker";
  } catch {
    const macDocker = "/Applications/Docker.app/Contents/Resources/bin/docker";
    if (existsSync(macDocker)) return macDocker;
  }

  throw new Error("Docker CLI недоступен. Запустите Docker Desktop и проверьте PATH.");
}

const docker = resolveDockerBinary();
const container = `supabase_db_${projectId}`;

function runDocker(args, options = {}) {
  return execFileSync(docker, args, {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "ignore"],
    ...options,
  });
}

function runSql(sql) {
  return runDocker([
    "exec",
    container,
    "psql",
    "-X",
    "-qAt",
    "-v",
    "ON_ERROR_STOP=1",
    "-U",
    "postgres",
    "-d",
    "postgres",
    "-c",
    sql,
  ]).trim();
}

function startSql(sql) {
  return new Promise((resolve) => {
    let settled = false;
    const child = spawn(
      docker,
      [
        "exec",
        container,
        "psql",
        "-X",
        "-qAt",
        "-v",
        "ON_ERROR_STOP=1",
        "-U",
        "postgres",
        "-d",
        "postgres",
        "-c",
        sql,
      ],
      { stdio: ["ignore", "ignore", "ignore"] },
    );

    child.once("error", () => {
      if (settled) return;
      settled = true;
      resolve(127);
    });
    child.once("close", (code) => {
      if (settled) return;
      settled = true;
      resolve(code ?? 1);
    });
  });
}

function ensure(condition, message) {
  if (!condition) throw new Error(message);
}

function asAuthenticated(userId, statements) {
  return [
    "BEGIN",
    "SET LOCAL ROLE authenticated",
    `SELECT set_config('request.jwt.claim.sub', '${userId}', true)`,
    ...statements,
    "COMMIT",
  ].join("; ");
}

async function main() {
  const inspection = runDocker([
    "inspect",
    "--format",
    "{{.State.Running}}|{{.Config.Image}}",
    container,
  ]).trim();
  ensure(inspection.startsWith("true|") && /supabase\/postgres:/i.test(inspection),
    "Не найден запущенный локальный контейнер Postgres Supabase для этого проекта.");

  const suffix = randomBytes(4).toString("hex");
  const users = ["owner", "first", "second"].map((label) => ({
    id: randomUUID(),
    username: `kt3_${label}_${suffix}`,
  }));
  const [owner, first, second] = users;

  const rows = users.map(({ id, username }) =>
    `('${id}', '${username}@example.invalid', '{"username":"${username}"}'::jsonb)`,
  );

  try {
    runSql(`INSERT INTO auth.users (id, email, raw_user_meta_data) VALUES ${rows.join(", ")}`);

    const ownerRole = runSql(
      `SELECT role::text FROM public.profiles WHERE id = '${owner.id}'`,
    );
    ensure(ownerRole === "user", "Новый Auth-пользователь получил неожиданную роль.");

    const createInvitation = (title, capacity) =>
      runSql(`
        INSERT INTO public.invitations (
          author_id, title, category, event_at, location, max_participants, status
        ) VALUES (
          '${owner.id}', '${title}', 'Тестовая категория',
          '2099-12-11 18:00:00+00', 'Вымышленная тестовая точка',
          ${capacity}, 'published'
        ) RETURNING id
      `);

    const joinAs = (userId, invitationId, holdSeconds = 0) =>
      asAuthenticated(userId, [
        `SELECT public.join_invitation('${invitationId}'::uuid)`,
        ...(holdSeconds > 0 ? [`SELECT pg_sleep(${holdSeconds})`] : []),
      ]);

    const lastSeatInvitation = createInvitation("Последнее тестовое место", 1);
    const ownerJoin = await startSql(joinAs(owner.id, lastSeatInvitation));
    ensure(ownerJoin !== 0, "Автор смог записаться на собственное приглашение.");

    const lastSeatResults = await Promise.all([
      startSql(joinAs(first.id, lastSeatInvitation)),
      startSql(joinAs(second.id, lastSeatInvitation)),
    ]);
    ensure(
      lastSeatResults.filter((code) => code === 0).length === 1,
      "На последнее место должна пройти ровно одна параллельная запись.",
    );

    const lastSeatState = runSql(`
      SELECT count(*)::integer || ':' || invitation.max_participants
      FROM public.participations AS participation
      JOIN public.invitations AS invitation ON invitation.id = participation.invitation_id
      WHERE invitation.id = '${lastSeatInvitation}'
      GROUP BY invitation.max_participants
    `);
    ensure(lastSeatState === "1:1", "Конкурентная запись нарушила лимит последнего места.");

    const updateRaceInvitation = createInvitation("Одновременная смена лимита", 2);
    const initialJoin = await startSql(joinAs(first.id, updateRaceInvitation));
    ensure(initialJoin === 0, "Не удалось подготовить запись перед тестом смены лимита.");

    const updateSql = asAuthenticated(owner.id, [
      `UPDATE public.invitations SET max_participants = 1 WHERE id = '${updateRaceInvitation}'`,
      "SELECT pg_sleep(0.6)",
    ]);
    const joinSql = joinAs(second.id, updateRaceInvitation, 0.6);
    const [concurrentUpdate, concurrentJoin] = await Promise.all([
      startSql(updateSql),
      startSql(joinSql),
    ]);

    ensure(
      (concurrentUpdate === 0) !== (concurrentJoin === 0),
      "При одновременной записи и снижении лимита ожидалось ровно одно успешное действие.",
    );

    const raceState = runSql(`
      SELECT count(participation.id)::integer || ':' || invitation.max_participants
      FROM public.invitations AS invitation
      LEFT JOIN public.participations AS participation ON participation.invitation_id = invitation.id
      WHERE invitation.id = '${updateRaceInvitation}'
      GROUP BY invitation.max_participants
    `);
    const [participantCount, maxParticipants] = raceState.split(":").map(Number);
    ensure(
      Number.isFinite(participantCount) &&
        Number.isFinite(maxParticipants) &&
        participantCount <= maxParticipants,
      "Параллельная запись и изменение лимита превысили вместимость.",
    );

    console.log(
      "Проверка пройдена: автору отказано; одно последнее место занял ровно один пользователь; параллельная запись и изменение лимита сохранили вместимость.",
    );
  } finally {
    runSql(`DELETE FROM auth.users WHERE id IN (${users.map(({ id }) => `'${id}'`).join(", ")})`);
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : "Локальная проверка не пройдена.");
  process.exitCode = 1;
});
