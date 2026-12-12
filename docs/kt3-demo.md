# Ручная демонстрация КТ-3 за 5 минут

## Условия

Демонстрация использует уже существующий изолированный стек
`radar-kt3-fulltest`:

| Сервис | Локальный адрес |
| --- | --- |
| Приложение | `http://127.0.0.1:3000` |
| Supabase API, Auth, PostgREST | `http://127.0.0.1:55321` |
| PostgreSQL | `127.0.0.1:55322` |
| Inbucket | `http://127.0.0.1:55324` |

Используй только два **уже существующих** аккаунта этой локальной базы:

- обычный пользователь с ролью `user`;
- модератор с ролью `moderator`.

Этот документ не создаёт аккаунты и не меняет роли. Логины и пароли не
записывай в документацию и не показывай в записи экрана. Если нужного аккаунта
нет, остановись и отдельно согласуй его подготовку.

Для демонстрации реального пустого состояния выбери аккаунт пользователя,
у которого нет собственных приглашений. Перед записью открой в кабинете обе
вкладки периода — «Предстоящие» и «Прошедшие» — и проверь, что список пуст. Это
должен быть ответ настоящего `get_my_invitations()`, без `?demo=...`. Не удаляй
существующие записи ради пустого экрана.

Не запускай `db reset`, не применяй облачные миграции и не удаляй контейнеры
или тома. Вымышленные приглашения из видеодемонстрации после неё удали через
интерфейс.

## Запуск приложения без `.env.local`

Команды создают временную копию приложения без `.env.local`, `.git` и секретов.
В ней используются только URL и publishable key, полученные из локального CLI;
ключи остаются в памяти процессов и не печатаются. `node_modules` берётся из
уже установленного проекта.

```bash
cd /Users/polinasvirid/product
export RADAR_FULLTEST_WORKDIR=/private/tmp/radar-kt3-full-stack-20261211

if command -v supabase >/dev/null 2>&1; then
  export RADAR_SUPABASE_BIN="$(command -v supabase)"
else
  export RADAR_SUPABASE_BIN="$(find "$HOME/.npm/_npx" -type f -path '*/node_modules/@supabase/cli-*/bin/supabase' -print -quit 2>/dev/null)"
fi
test -x "$RADAR_SUPABASE_BIN" || { echo 'Supabase CLI не найден; остановитесь.'; exit 1; }

export RADAR_DEMO_DIR="$(mktemp -d /private/tmp/radar-kt3-demo.XXXXXX)"
cp -R app components lib public "$RADAR_DEMO_DIR/"
for file in package.json next.config.ts postcss.config.mjs tsconfig.json next-env.d.ts; do
  if [ -f "$file" ]; then cp "$file" "$RADAR_DEMO_DIR/"; fi
done
ln -s "$PWD/node_modules" "$RADAR_DEMO_DIR/node_modules"

node <<'NODE'
const { existsSync, readFileSync } = require('node:fs');
const { join } = require('node:path');
const { spawnSync } = require('node:child_process');

async function main() {
  const workdir = process.env.RADAR_FULLTEST_WORKDIR;
  const configPath = join(workdir, 'supabase', 'config.jsonc');
  const config = readFileSync(configPath, 'utf8');
  if (!/"project_id"\s*:\s*"radar-kt3-fulltest"/.test(config) ||
      !/"port"\s*:\s*55321/.test(config) ||
      existsSync(join(workdir, 'supabase', '.temp', 'project-ref'))) {
    throw new Error('Локальный project id/порт не совпал; запуск отменён.');
  }

  const cli = spawnSync(process.env.RADAR_SUPABASE_BIN,
    ['status', '--workdir', workdir, '-o', 'json'], {
      encoding: 'utf8',
      env: { PATH: process.env.PATH, HOME: process.env.HOME, SUPABASE_TELEMETRY_DISABLED: '1' },
    });
  if (cli.error || cli.status !== 0) throw new Error('Локальный Supabase status недоступен.');

  const status = JSON.parse(cli.stdout);
  const api = new URL(status.API_URL);
  const db = new URL(status.DB_URL);
  const publishableKey = status.PUBLISHABLE_KEY || status.ANON_KEY;
  if (!['localhost', '127.0.0.1'].includes(api.hostname) || api.port !== '55321' ||
      !['localhost', '127.0.0.1'].includes(db.hostname) || db.port !== '55322' ||
      !publishableKey) {
    throw new Error('CLI сообщил нецелевой адрес; запуск отменён.');
  }

  const headers = { apikey: publishableKey, Authorization: `Bearer ${publishableKey}` };
  const [auth, rest] = await Promise.all([
    fetch(new URL('/auth/v1/health', api), { headers }),
    fetch(new URL('/rest/v1/', api), { headers }),
  ]);
  if (!auth.ok || !rest.ok) throw new Error('Локальные Auth/PostgREST недоступны.');
  console.log('Подтверждён только radar-kt3-fulltest; Auth и PostgREST доступны.');

  const appEnv = {
    PATH: process.env.PATH,
    HOME: process.env.HOME,
    TMPDIR: process.env.TMPDIR || '/private/tmp',
    NEXT_PUBLIC_SUPABASE_URL: api.origin,
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: publishableKey,
    SUPABASE_TELEMETRY_DISABLED: '1',
    NEXT_TELEMETRY_DISABLED: '1',
  };
  const app = spawnSync('npm',
    ['run', 'dev', '--', '--hostname', '127.0.0.1', '--port', '3000'], {
      cwd: process.env.RADAR_DEMO_DIR,
      env: appEnv,
      stdio: 'inherit',
    });
  if (app.error) throw new Error('Не удалось запустить локальное приложение.');
  process.exitCode = app.status ?? 1;
}

main().catch((error) => {
  console.error(error.message || 'Проверка локального запуска не прошла.');
  process.exitCode = 1;
});
NODE
```

Когда Next.js сообщит, что сервер готов, открой `http://127.0.0.1:3000`.
Остановка — `Ctrl+C`. `RADAR_DEMO_DIR` указывает только на временную копию
приложения; очисти её после демонстрации командой `rm -rf "$RADAR_DEMO_DIR"`.
Это не затрагивает контейнеры или PostgreSQL volume.

Если проверка CLI остановилась, не подменяй адрес вручную и не запускай сброс
БД. Сначала проверь состояние изолированного стека отдельно.

## URL для ручной проверки

| Что показать | URL |
| --- | --- |
| Форум и поиск | `http://127.0.0.1:3000/` |
| Вход пользователя или модератора | `http://127.0.0.1:3000/login` |
| Реальный личный кабинет | `http://127.0.0.1:3000/account` |
| Создание приглашения | `http://127.0.0.1:3000/invitations/new` |
| Клиентская валидация, предпросмотр | `http://127.0.0.1:3000/invitations/new?demo=validation` |
| Демонстрация серверной ошибки | `http://127.0.0.1:3000/invitations/new?demo=server-error` |
| Детали и редактирование | перейти по карточке; редактирование — `/invitations/<id>/edit` |

`demo=server-error` намеренно показывает помеченную демонстрационную ошибку и
не отправляет запрос и не меняет данные. Это визуальное состояние, а не
искусственная поломка локального API. Для реальной серверной ошибки есть
автоматический E2E-сценарий с локальным HTTP 503 перехватом.

## Сценарий видеозаписи — до 5 минут

Перед записью подготовь два вымышленных набора полей, чтобы быстро вставлять
текст. Не показывай пароль или email в кадре дольше, чем нужно для входа.

| Время | Действие |
| --- | --- |
| 0:00–0:20 | Открой `/login`, войди под существующим пользователем. На `/account` покажи роль «пользователь». |
| 0:20–0:35 | В «Организую» проверь пустой список и в обоих периодах. Покажи, что состояние пришло с реальной БД и нет demo-пометки. |
| 0:35–0:55 | Открой `/invitations/new`, оставь обязательные поля пустыми и нажми «Опубликовать». Покажи клиентские ошибки; запись не отправляется. |
| 0:55–1:15 | В отдельной вкладке открой `?demo=server-error`, заполни обязательные поля, нажми «Опубликовать». Покажи помеченное сообщение; объясни, что предпросмотр не посылает запрос. |
| 1:15–2:05 | Вернись к реальной форме. Создай и опубликуй вымышленное приглашение A. Открой карточку, перейди в редактирование, измени название и сохрани. |
| 2:05–2:30 | Удали приглашение A как автор через детали или кабинет. При чистом тестовом аккаунте снова покажи пустой список, полученный из БД. |
| 2:30–3:10 | Создай и опубликуй приглашение B. На его деталях под пользователем покажи кнопку «Редактировать». Выйди. |
| 3:10–3:45 | Войди под существующим модератором, покажи роль в кабинете, найди B через форум и открой детали. «Редактировать» отсутствует, «Удалить» доступно. |
| 3:45–4:20 | Удали B как модератор и подтверди действие. Это демонстрирует удаление чужой публикации без права редактирования. |
| 4:20–4:35 | Выйди из аккаунта модератора. Заверши запись. |

Используй только вымышленные значения, например «Кинопоказ для проверки
KT3-A», категория «Кино», место «Локальная тестовая площадка, зал 2», 3
дополнительных участника и будущую дату. Для B используй другое тестовое
название. Если в выбранном аккаунте есть прежние приглашения, не удаляй их:
выбери уже существующий чистый аккаунт либо согласуй отдельную подготовку
данных.
