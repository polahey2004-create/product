import { spawnSync } from "node:child_process";
import { readFileSync, existsSync, symlinkSync } from "node:fs";
import { cp, mkdtemp, rm } from "node:fs/promises";
import { resolve, join } from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";

const repoRoot = resolve(fileURLToPath(new URL("..", import.meta.url)));
const workdir = resolve(
  process.env.RADAR_AUTH_SUPABASE_WORKDIR ?? "/private/tmp/radar-kt3-full-stack-20261211",
);
const configPath = join(workdir, "supabase", "config.jsonc");
const localOnlyError =
  "Авторизационные e2e остановлены: нужен изолированный radar-kt3-fulltest на 127.0.0.1:55321.";

if (!existsSync(configPath)) {
  console.error(`${localOnlyError} Укажите RADAR_AUTH_SUPABASE_WORKDIR.`);
  process.exit(1);
}

const configText = readFileSync(configPath, "utf8");
const projectId = configText.match(/["']?project_id["']?\s*[:=]\s*["']([^"']+)["']/i)?.[1];
if (projectId !== "radar-kt3-fulltest") {
  console.error(`${localOnlyError} ID локального проекта не совпадает.`);
  process.exit(1);
}

const localEnv = {
  ...process.env,
  PATH: `/Applications/Docker.app/Contents/Resources/bin:${process.env.PATH ?? ""}`,
  SUPABASE_TELEMETRY_DISABLED: "1",
  npm_config_offline: "true",
};
const cli = spawnSync(
  "npx",
  [
    "--no-install",
    "supabase",
    "status",
    "--workdir",
    workdir,
    "-o",
    "json",
    "--override-name",
    "auth.publishable_key=PUBLISHABLE_KEY",
  ],
  {
    cwd: repoRoot,
    encoding: "utf8",
    timeout: 30_000,
    maxBuffer: 4 * 1024 * 1024,
    env: localEnv,
  },
);
if (cli.error || cli.status !== 0) {
  console.error(`${localOnlyError} Не удалось получить статус через локально доступный Supabase CLI.`);
  process.exit(1);
}

let status;
try {
  status = JSON.parse(cli.stdout);
} catch {
  console.error(`${localOnlyError} CLI не вернул статус JSON.`);
  process.exit(1);
}

const apiUrl = status.API_URL ?? status.api_url;
const publishableKey = status.PUBLISHABLE_KEY ?? status.ANON_KEY ?? status.anon_key;
let api;
try {
  api = new URL(apiUrl);
} catch {
  console.error(localOnlyError);
  process.exit(1);
}
if (!(["127.0.0.1", "localhost"].includes(api.hostname)) || api.port !== "55321" || !publishableKey) {
  console.error(localOnlyError);
  process.exit(1);
}

const headers = { apikey: publishableKey, Authorization: `Bearer ${publishableKey}` };
async function checkService(path) {
  const response = await fetch(new URL(path, api), { headers, signal: AbortSignal.timeout(5_000) });
  return response.ok;
}

try {
  const [authReady, restReady] = await Promise.all([
    checkService("/auth/v1/health"),
    checkService("/rest/v1/"),
  ]);
  if (!authReady || !restReady) throw new Error("local services are not ready");
} catch {
  console.error(`${localOnlyError} Auth или PostgREST недоступен.`);
  process.exit(1);
}

let mailUrl;
try {
  mailUrl = new URL(status.MAILPIT_URL);
} catch {
  console.error(`${localOnlyError} Локальный URL Mailpit/Inbucket отсутствует.`);
  process.exit(1);
}
if (!["127.0.0.1", "localhost"].includes(mailUrl.hostname) || mailUrl.port !== "55324") {
  console.error(`${localOnlyError} Почтовый сервис должен быть локальным и использовать порт 55324.`);
  process.exit(1);
}
try {
  const response = await fetch(mailUrl, { signal: AbortSignal.timeout(5_000) });
  if (!response.ok) throw new Error("local mail service is not ready");
} catch {
  console.error(`${localOnlyError} Не найден локальный Inbucket на 127.0.0.1:55324.`);
  process.exit(1);
}

const appDir = await mkdtemp(join(tmpdir(), "radar-auth-e2e-app-"));
try {
  for (const directory of ["app", "components", "lib", "public"]) {
    await cp(join(repoRoot, directory), join(appDir, directory), { recursive: true });
  }
  for (const file of ["next.config.ts", "postcss.config.mjs", "tsconfig.json", "next-env.d.ts", "package.json"]) {
    const source = join(repoRoot, file);
    if (existsSync(source)) await cp(source, join(appDir, file));
  }
  symlinkSync(join(repoRoot, "node_modules"), join(appDir, "node_modules"), "dir");

  const result = spawnSync(
    process.execPath,
    [join(repoRoot, "node_modules", "@playwright", "test", "cli.js"), "test", "--config=playwright.auth.config.ts"],
    {
      cwd: repoRoot,
      stdio: "inherit",
      env: {
        ...localEnv,
        RADAR_AUTH_LOCAL_ONLY: "1",
        RADAR_AUTH_MAIL_URL: mailUrl.origin,
        RADAR_AUTH_APP_DIR: appDir,
        NEXT_TELEMETRY_DISABLED: "1",
        ...(existsSync("/Applications/Google Chrome.app/Contents/MacOS/Google Chrome")
          ? { RADAR_AUTH_CHROME_PATH: "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" }
          : {}),
        NEXT_PUBLIC_SUPABASE_URL: api.origin,
        NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: publishableKey,
      },
    },
  );
  process.exitCode = result.status ?? 1;
} finally {
  await rm(appDir, { recursive: true, force: true });
}
