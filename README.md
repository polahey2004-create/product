# Радар

Радар — веб-приложение для поиска компании
на мероприятия и знакомства с людьми
по общим интересам.

Индивидуальный проект по дисциплине
«Техническая грамотность», ИТМО.

## Технологический стек

- Node.js 24 LTS
- Next.js 16
- React 19
- TypeScript 5
- Tailwind CSS 4
- Supabase Auth, Postgres и RLS
- Vitest
- Playwright

## Локальный запуск

Для запуска необходимы Node.js 24 LTS и Git.

Клонировать репозиторий:

```bash
git clone https://github.com/polahey2004-create/product.git
cd product
```

На macOS при установленном nvm:

```bash
nvm install 24
nvm use 24
```

Установить зависимости и запустить приложение:

```bash
npm ci
npm run dev
```

Открыть в браузере http://localhost:3000.

Для главной страницы API-ключи не нужны. Для настоящей регистрации и входа
нужен локальный файл `.env.local` с `NEXT_PUBLIC_SUPABASE_URL` и
`NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`; значения берутся в Supabase, ключи не
публикуются и не добавляются в Git. Auth использует publishable key в браузере,
а таблицы защищаются RLS.

## Документация проекта

- [PRODUCT.md](./PRODUCT.md) — описание продукта.
- [CLAUDE.md](./CLAUDE.md) — правила разработки.
- [AGENTS.md](./AGENTS.md) — инструкции для ИИ-агентов.
- [DESIGN.md](./DESIGN.md) — визуальная система.
- [DECISIONS.md](./DECISIONS.md) — журнал решений.
- [docs/kt3-demo.md](./docs/kt3-demo.md) — безопасный запуск и сценарий демонстрации КТ-3 за 5 минут на изолированном локальном стеке.
- [docs/security.md](./docs/security.md) — модель безопасности и фактические результаты проверок.

### Финальная проверка безопасности КТ-3 — 12.12.2026

Gitleaks 8.30.1 проверил 16 коммитов во всех refs с полной редакцией значений:
утечек не найдено. `.env.local` не отслеживается Git и исключён правилом
`.gitignore`; `.env.example` содержит только четыре имени переменных с пустыми
значениями. Исторический скан не проверяет незакоммиченные, игнорируемые и
неотслеживаемые файлы; подробные команды, ограничения и результаты — в
[отчёте безопасности](./docs/security.md).
Для ручного показа приложения используй [инструкцию демонстрации КТ-3](./docs/kt3-demo.md).

## Текущее состояние

Настроено окружение разработки и авторский дизайн проекта.

Форум и поиск подключены к опубликованным приглашениям Supabase. Доступны
страница приглашения, создание/редактирование/удаление, участие, отмена участия
и личный кабинет. Регистрация и вход используют Supabase Auth. ИИ-помощник
подбирает опубликованные мероприятия через серверный маршрут GigaChat; V6
зафиксирована как финальная учебная версия. Оценка качества и известные
ограничения приведены в [отчёте V6](docs/llm-evals.md#результаты-реального-eval-v6--16122026).

### Визуальная оболочка и темы

На ветке `feat/ui-restoration` реализована общая оболочка мобильного интерфейса,
навигация и переключение лаймовой/розовой темы. Восстановлены экраны форума,
детальной страницы и создания мероприятия, анкеты, профиля, избранного, выбора
темы и помощника; также обновлены экраны авторизации. Пользователь подтвердил
окончательную визуальную приёмку приложения 16.12.2026. Это визуальная оценка и
не заменяет технические проверки.

Вошедший пользователь может сохранять опубликованные мероприятия: записи
хранятся в `favorites`, ограничены RLS текущего аккаунта и не зависят от поискового
запроса форума. Для этой функции нужна миграция
`20261214120000_create_favorites.sql`; её состояние в облачной базе следует
проверять отдельно перед деплоем. Добавление в избранное не записывает пользователя
на мероприятие.

См. [спецификацию визуального восстановления](docs/specs/ui-restoration-and-themes.md),
[решение об отдельной ветке](DECISIONS.md) и
[спецификацию постоянного избранного](docs/specs/favorites-persistence.md).

### Матрица экранов авторизации

| Страница | Назначение | Демонстрационный URL состояния |
| --- | --- | --- |
| `/welcome` | Фирменная заставка и переход к входу/регистрации | `/welcome` |
| `/login` | Вход email + пароль | `/login?demo=error` |
| `/register` | Создание пользователя и профиля | `/register?demo=loading` |
| `/confirm-email` | Инструкция и повторная отправка подтверждения | `/confirm-email?demo=success&email=demo%40example.invalid` |
| `/forgot-password` | Запрос письма для восстановления | `/forgot-password?demo=success` |
| `/reset-password` | Установка нового пароля | `/reset-password?demo=error` |
| `/account` | Роль текущего пользователя и выход | Доступна после настоящего входа |
| `/assistant` | ИИ-помощник и реальные рекомендации | [загрузка](http://localhost:3000/assistant?demo=loading), [ошибка проверки ответа](http://localhost:3000/assistant?demo=error), [таймаут](http://localhost:3000/assistant?demo=timeout) |

У состояний помощника параметр `demo` только показывает локально заданное
состояние. Он отключает Supabase, серверный API рекомендаций и обращения к LLM;
рекомендации и ответы модели не подменяются. Кнопка «Повторить» в режиме ошибки
открывает демонстрационное состояние загрузки.

Параметр `demo` показывает только видимую пометку предпросмотра и не выдаёт
сессию, не подтверждает email и не изменяет роль. Все действия форм по-прежнему
направлены в Supabase Auth.

### Матрица экранов приглашений КТ-2/КТ-3

| Экран | Настоящий маршрут | Демо-состояния для ручной проверки |
| --- | --- | --- |
| Форум и поиск | `/` | [загрузка](http://localhost:3000/?demo=loading), [пустая выдача](http://localhost:3000/?demo=empty), [ошибка](http://localhost:3000/?demo=error), [пример карточек](http://localhost:3000/?demo=success) |
| Приглашение | `/invitations/<id>` | [загрузка](http://localhost:3000/invitations/board-games?demo=loading), [не найдено](http://localhost:3000/invitations/board-games?demo=empty), [ошибка](http://localhost:3000/invitations/board-games?demo=error), [пример](http://localhost:3000/invitations/board-games?demo=success) |
| Создание | `/invitations/new` | [загрузка](http://localhost:3000/invitations/new?demo=loading), [пустая форма](http://localhost:3000/invitations/new?demo=empty), [ошибка](http://localhost:3000/invitations/new?demo=error), [валидация](http://localhost:3000/invitations/new?demo=validation), [серверная ошибка](http://localhost:3000/invitations/new?demo=server-error), [успех](http://localhost:3000/invitations/new?demo=success) |
| Редактирование | `/invitations/<id>/edit` | [загрузка](http://localhost:3000/invitations/board-games/edit?demo=loading), [пустая форма](http://localhost:3000/invitations/board-games/edit?demo=empty), [ошибка](http://localhost:3000/invitations/board-games/edit?demo=error), [валидация](http://localhost:3000/invitations/board-games/edit?demo=validation), [серверная ошибка](http://localhost:3000/invitations/board-games/edit?demo=server-error), [успех](http://localhost:3000/invitations/board-games/edit?demo=success) |
| Личный кабинет | `/account` | [загрузка](http://localhost:3000/account?demo=loading), [пустое состояние](http://localhost:3000/account?demo=empty), [ошибка](http://localhost:3000/account?demo=error), [пример](http://localhost:3000/account?demo=success) |

Чтобы проверить реальные данные, запускайте приложение с локальным Supabase и
войдите через `/login`. Демо-состояния показывают вымышленные материалы,
помечены уведомлением, не создают сессию и отключают запись/изменение данных.
Маршрут `/account?demo=success` — только визуальный предпросмотр; он не открывает
настоящий личный кабинет.

Оригинальные материалы экранов находятся в `docs/event-design/`. Демонстрационные
кадры для ручной проверки: [docs/screens](./docs/screens/). В каталоге есть все
состояния на 375 px, все состояния форума и успешные экраны приглашения,
создания, редактирования и кабинета на 768 и 1440 px.

**Автоматические проверки приглашений:** `npm run test:kt2:e2e` проверяет поиск,
карточки, клавиатурное управление и адаптивность; `npm run test:invitations:e2e`
проверяет локальную БД, пользовательский CRUD публикаций и черновиков, участие,
ошибки и прямые API/RLS-права; `npm run capture:kt2:screens` обновляет
скриншоты. Эти команды рассчитаны на уже работающий изолированный проект
`radar-kt3-fulltest` с API `127.0.0.1:55321` и не сбрасывают базу. Первый
интеграционный запуск применяет только предусмотренную локальную migration
`get_my_invitations()`.
## Проверки
```text
npm run typecheck
npm test
npm run build
npx playwright install chromium
npm run test:e2e
RADAR_AUTH_SUPABASE_WORKDIR=/private/tmp/radar-kt3-full-stack-20261211 npm run test:auth:e2e
npm run build:local
npm run test:kt2:e2e
npm run test:invitations:e2e
npm run capture:kt2:screens
```

CI запускает `typecheck`, unit-тесты, production build и браузерные тесты из
`tests/e2e`; он не поднимает Supabase и не выполняет Auth/RLS-интеграцию.
Авторизационные и DB/RLS-сценарии запускаются отдельно на изолированном локальном
проекте. Smoke-тест — пример инструмента, он не заменяет полный сценарий приёмки.

Авторизационные e2e-тесты запускаются отдельно от публичного smoke-набора.
Скрипт `test:auth:e2e` требует изолированный Supabase с API на
`127.0.0.1:55321`, проверяет локальные Auth и PostgREST и отклоняет любой
внешний URL. Для проверки писем используется локальный Inbucket, входящий в
стек Supabase.

## Карта
- app/page.tsx — старт; app/api/health/route.ts — серверный маршрут для Network.
- components/course-card.tsx — компонент с props для МЗ-2, не button.tsx.
- components/ui/button.tsx — локальная адаптация shadcn/ui на Radix с asChild.
- app/globals.css — токены Tailwind 4 через @theme.
- PRODUCT.md, CLAUDE.md, DESIGN.md, DECISIONS.md — заполнить под свой продукт.
- tests/unit и tests/e2e, .github/workflows/ci.yml — работающие примеры проверок.
- `docs/specs/kt3-authentication.md` — спецификация авторизации.
- `app/login`, `app/register`, `app/confirm-email`, `app/forgot-password`,
  `app/reset-password`, `app/account` — экраны Auth и текущий профиль.
- `docs` и `supabase/migrations` — спецификации, документация и схема данных.

Пошаговая финальная проверка КТ-5 и порядок публикации на Vercel описаны в
[`docs/kt5-release.md`](docs/kt5-release.md). Она включает локальные E2E/RLS,
миграции, воспроизводимые состояния помощника и ручные настройки окружений;
сама публикация из этой инструкции не выполняется.

## Путь по курсу
Пара 1: запуск и PRODUCT. Пара 2: свои правила, спецификация/план/фича/коммит, git revert и решения. Пары 3–4: экраны и свой UI-kit. Пары 5–6: схема, CRUD, роли, RLS, аудит. Пары 7–8: сценарные тесты, PR, деплой/откат/мониторинг. Пары 9–10: LLM/evals и передача.

Не коммитить реальные .env, ключи и тестовые пароли. .env.example содержит только имена. Публикация репозитория на GitHub не заменяет деплой на Vercel. Баллы и сроки — по выданному силлабусу.

## Демонстрационный вход

Блок входа под тестовыми аккаунтами отключён по умолчанию. Настройте два обычных
вымышленных пользователя только в изолированном Supabase-проекте и задайте
серверные `RADAR_DEMO_*` переменные из `.env.example`. Для Vercel используйте
отдельное тестовое Supabase-окружение только для Preview и включайте
`RADAR_DEMO_LOGIN_ENABLED` только там; Production должен оставаться выключенным и
не содержать этих учётных данных. Подробная последовательность — в
[`docs/specs/demo-login.md`](docs/specs/demo-login.md).
