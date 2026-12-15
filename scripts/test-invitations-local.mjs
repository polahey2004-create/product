import { spawnSync } from "node:child_process";
import { cp, mkdir, mkdtemp, rm, symlink, copyFile, readdir } from "node:fs/promises";
import { existsSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createClient } from "@supabase/supabase-js";

const repoRoot = resolve(fileURLToPath(new URL("..", import.meta.url)));
const workdir = resolve(process.env.RADAR_INVITATIONS_SUPABASE_WORKDIR ?? "/private/tmp/radar-kt3-full-stack-20261211");
const mode = process.argv[2] ?? "integration";
const localError = "Локальная проверка остановлена: требуется только работающий radar-kt3-fulltest на 127.0.0.1:55321.";
const dockerPath = `/Applications/Docker.app/Contents/Resources/bin:${process.env.PATH ?? ""}`;
const systemChrome = [
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/Applications/Chromium.app/Contents/MacOS/Chromium",
].find((candidate) => existsSync(candidate));
const localEnv = {
  ...process.env,
  PATH: dockerPath,
  npm_config_offline: "true",
  SUPABASE_TELEMETRY_DISABLED: "1",
  NEXT_TELEMETRY_DISABLED: "1",
};

function stop(message) {
  throw new Error(message);
}

function run(command, args, options = {}) {
  const result = spawnSync(command, args, {
    cwd: repoRoot,
    env: localEnv,
    encoding: "utf8",
    timeout: options.timeout ?? 120_000,
    maxBuffer: 8 * 1024 * 1024,
    stdio: options.inherit ? "inherit" : "pipe",
  });
  if (result.error || result.status !== 0) {
    stop(options.failureMessage ?? `Не выполнен этап ${options.label ?? "локальной проверки"}.`);
  }
  return result.stdout ?? "";
}

function parseLocalUrl(value, expectedPort, scheme) {
  if (typeof value !== "string") return false;
  if (scheme === "http") {
    const match = value.match(/^https?:\/\/(127\.0\.0\.1|localhost):(\d+)\/?$/);
    return Boolean(match && match[2] === expectedPort);
  }
  const match = value.match(/^postgres(?:ql)?:\/\/[^@/]+@(127\.0\.0\.1|localhost):(\d+)\//);
  return Boolean(match && match[2] === expectedPort);
}

async function localPreflight() {
  const configPath = join(workdir, "supabase", "config.jsonc");
  if (!existsSync(configPath)) stop("Не найден конфиг выделенного тестового workdir.");
  const configText = readFileSync(configPath, "utf8");
  const projectId = configText.match(/["']?project_id["']?\s*[:=]\s*["']([^"']+)["']/i)?.[1];
  if (projectId !== "radar-kt3-fulltest" || !configText.match(/"port"\s*:\s*55321/)) {
    stop("ID проекта или порт API не совпадают.");
  }
  if (existsSync(join(workdir, "supabase", ".temp", "project-ref"))) {
    stop("Изолированный workdir содержит облачную привязку; дальнейшие действия отменены.");
  }

  const statusText = run("npx", [
    "--no-install", "supabase", "status", "--workdir", workdir, "-o", "json",
    "--override-name", "auth.publishable_key=PUBLISHABLE_KEY",
  ], { timeout: 45_000, label: "проверки статуса", failureMessage: "Supabase CLI не подтвердил локальный стек." });
  let status;
  try { status = JSON.parse(statusText); } catch { stop("CLI вернул некорректный статус."); }

  const apiUrl = status.API_URL;
  const dbUrl = status.DB_URL;
  const publishableKey = status.PUBLISHABLE_KEY ?? status.ANON_KEY;
  const serviceRoleKey = status.SERVICE_ROLE_KEY;
  if (!parseLocalUrl(apiUrl, "55321", "http") || !parseLocalUrl(dbUrl, "55322", "postgres") || !publishableKey) {
    stop("CLI сообщил адрес, который не соответствует изолированному локальному проекту.");
  }

  const dockerOutput = run("docker", ["ps", "--filter", "name=supabase_db_radar-kt3-fulltest", "--format", "{{.Names}}|{{.Status}}"], {
    label: "проверки контейнера базы",
    failureMessage: "Не удалось проверить контейнер базы локального проекта.",
  });
  if (!dockerOutput.split(/\r?\n/u).some((line) => line.startsWith("supabase_db_radar-kt3-fulltest|Up "))) {
    stop("Контейнер БД изолированного проекта не запущен.");
  }

  const api = new URL(apiUrl);
  if (!["127.0.0.1", "localhost"].includes(api.hostname) || api.port !== "55321") stop("API не использует loopback и порт 55321.");
  const headers = { apikey: publishableKey, Authorization: `Bearer ${publishableKey}` };
  const [authHealth, restHealth] = await Promise.all([
    fetch(new URL("/auth/v1/health", api), { headers, signal: AbortSignal.timeout(5_000) }).catch(() => null),
    fetch(new URL("/rest/v1/", api), { headers, signal: AbortSignal.timeout(5_000) }).catch(() => null),
  ]);
  if (!authHealth?.ok || !restHealth?.ok) stop("Auth или PostgREST недоступен на локальном API.");

  return { apiUrl: api.origin, publishableKey, serviceRoleKey };
}

async function installApprovedMigrationInLocalWorkdir() {
  const migrationDirectory = join(workdir, "supabase", "migrations");
  const testDirectory = join(workdir, "supabase", "tests", "database");
  await mkdir(migrationDirectory, { recursive: true });
  await mkdir(testDirectory, { recursive: true });
  for (const migrationName of [
    "20261212120000_my_invitations_rpc.sql",
    "20261214120000_create_favorites.sql",
  ]) {
    const sourceMigration = join(repoRoot, "supabase", "migrations", migrationName);
    await copyFile(sourceMigration, join(migrationDirectory, migrationName));
  }
  const sourceTests = join(repoRoot, "supabase", "tests", "database");
  for (const entry of await readdir(sourceTests, { withFileTypes: true })) {
    if (entry.isFile() && entry.name.endsWith(".sql")) {
      await copyFile(join(sourceTests, entry.name), join(testDirectory, entry.name));
    }
  }

  run("npx", ["--no-install", "supabase", "migration", "up", "--local", "--workdir", workdir], {
    timeout: 120_000,
    inherit: true,
    label: "применения утверждённых миграций локального теста",
    failureMessage: "Не удалось применить миграцию к изолированному локальному стеку.",
  });
  run("npx", ["--no-install", "supabase", "test", "db", "--workdir", workdir], {
    timeout: 120_000,
    inherit: true,
    label: "pgTAP",
    failureMessage: "pgTAP проверка локальной схемы не прошла.",
  });
  run("npx", ["--no-install", "supabase", "db", "lint", "--local", "--fail-on", "error", "--workdir", workdir], {
    timeout: 120_000,
    inherit: true,
    label: "SQL lint",
    failureMessage: "SQL lint локальной схемы не прошёл.",
  });
}

function buildTestAccount(label) {
  const suffix = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`.replace(/[^a-z0-9]/giu, "").toLowerCase();
  return {
    label,
    username: `kt3_${label}_${suffix.slice(0, 9)}`.slice(0, 24),
    email: `radar-${label}-${suffix.slice(0, 8)}@example.invalid`,
    password: `RadarLocal-${suffix}!x9`,
    id: "",
  };
}

async function provisionAccounts(apiUrl, serviceRoleKey) {
  if (typeof serviceRoleKey !== "string" || serviceRoleKey.length < 20) stop("CLI не предоставил локальный административный ключ для фикстур.");
  const admin = createClient(apiUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
  });
  const accounts = [buildTestAccount("owner"), buildTestAccount("attendee"), buildTestAccount("moderator")];
  try {
    for (const account of accounts) {
      const { data, error } = await admin.auth.admin.createUser({
        email: account.email,
        password: account.password,
        email_confirm: true,
        user_metadata: { username: account.username },
      });
      if (error || !data.user) stop("Не удалось создать временную вымышленную Auth-фикстуру в локальной базе.");
      account.id = data.user.id;
    }
    const moderator = accounts.find((account) => account.label === "moderator");
    if (!moderator || !/^[0-9a-f-]{36}$/iu.test(moderator.id)) stop("Не удалось подготовить локальный профиль модератора.");
    const dbContainer = "supabase_db_radar-kt3-fulltest";
    const promotionSql = `UPDATE public.profiles SET role = 'moderator'::public.app_role WHERE id = '${moderator.id}'::uuid;`;
    const result = spawnSync("docker", ["exec", dbContainer, "psql", "-U", "postgres", "-d", "postgres", "-v", "ON_ERROR_STOP=1", "-c", promotionSql], {
      cwd: repoRoot,
      env: localEnv,
      encoding: "utf8",
      timeout: 20_000,
      maxBuffer: 2 * 1024 * 1024,
    });
    if (result.error || result.status !== 0) stop("Не удалось назначить модератора только для временной локальной фикстуры.");
    return { admin, accounts };
  } catch (error) {
    for (const account of accounts) {
      if (account.id) await admin.auth.admin.deleteUser(account.id).catch(() => undefined);
    }
    throw error;
  }
}

async function createTempApp() {
  const appDir = await mkdtemp(join(tmpdir(), "radar-kt2-kt3-local-app-"));
  for (const directory of ["app", "components", "lib", "public"]) await cp(join(repoRoot, directory), join(appDir, directory), { recursive: true });
  for (const file of ["next.config.ts", "postcss.config.mjs", "tsconfig.json", "next-env.d.ts", "package.json"]) {
    const source = join(repoRoot, file);
    if (existsSync(source)) await copyFile(source, join(appDir, file));
  }
  await symlink(join(repoRoot, "node_modules"), join(appDir, "node_modules"), "dir");
  return appDir;
}

function runPlaywright(config, appDir, local, accounts = []) {
  const accountEnvironment = {};
  for (const account of accounts) {
    accountEnvironment[`RADAR_INVITATIONS_${account.label.toUpperCase()}_EMAIL`] = account.email;
    accountEnvironment[`RADAR_INVITATIONS_${account.label.toUpperCase()}_PASSWORD`] = account.password;
  }
  const env = {
    ...localEnv,
    RADAR_TEST_APP_DIR: appDir,
    RADAR_INVITATIONS_LOCAL_ONLY: accounts.length ? "1" : "0",
    ...(systemChrome ? { RADAR_CHROMIUM_EXECUTABLE_PATH: systemChrome } : {}),
    NEXT_PUBLIC_SUPABASE_URL: local.apiUrl,
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: local.publishableKey,
    ...accountEnvironment,
  };
  const playwrightCli = join(repoRoot, "node_modules", "@playwright", "test", "cli.js");
  const result = spawnSync(process.execPath, [playwrightCli, "test", `--config=${config}`], {
    cwd: repoRoot,
    env,
    stdio: "inherit",
    timeout: 10 * 60_000,
  });
  return result.status ?? 1;
}

function runLocalBuild(appDir, local) {
  const result = spawnSync("npm", ["run", "build"], {
    cwd: appDir,
    env: {
      ...localEnv,
      NEXT_PUBLIC_SUPABASE_URL: local.apiUrl,
      NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: local.publishableKey,
    },
    stdio: "inherit",
    timeout: 10 * 60_000,
  });
  return result.status ?? 1;
}

async function main() {
  if (!["visual", "integration", "screenshots", "build"].includes(mode)) stop("Неизвестный режим локальной проверки.");
  let local = null;
  let fixtures = null;
  let appDir = null;
  let resultCode = 1;
  try {
    local = await localPreflight();
    if (mode === "integration") {
      await installApprovedMigrationInLocalWorkdir();
      fixtures = await provisionAccounts(local.apiUrl, local.serviceRoleKey);
    }
    appDir = await createTempApp();
    if (mode === "build") {
      resultCode = runLocalBuild(appDir, local);
    } else {
      const config = mode === "visual"
        ? "playwright.kt2.config.ts"
        : mode === "integration"
          ? "playwright.invitations.config.ts"
          : "playwright.screenshots.config.ts";
      resultCode = runPlaywright(config, appDir, local, fixtures?.accounts ?? []);
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : "Неизвестная ошибка проверки.";
    console.error(`${localError} ${message}`);
  } finally {
    if (fixtures) {
      for (const account of fixtures.accounts) {
        if (account.id) {
          const { error } = await fixtures.admin.auth.admin.deleteUser(account.id);
          if (error) console.error("Не удалось удалить временную Auth-фикстуру; она принадлежит локальному тестовому сценарию.");
        }
      }
    }
    if (appDir) await rm(appDir, { recursive: true, force: true });
  }
  process.exitCode = resultCode;
}

await main();
