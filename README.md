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

## Текущее состояние

Настроено окружение разработки.
Выполнена базовая адаптация визуального оформления
под авторский дизайн проекта в Figma.

Реализованы демонстрационный поиск приглашений, схема данных КТ-3 и экраны
регистрации/авторизации. Auth-письма и redirect URL требуют настройки в
параметрах Supabase-проекта перед размещением приложения. ИИ-помощник остаётся
на этапе разработки.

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

Параметр `demo` показывает только видимую пометку предпросмотра и не выдаёт
сессию, не подтверждает email и не изменяет роль. Все действия форм по-прежнему
направлены в Supabase Auth.
## Проверки
```text
npm run typecheck
npm test
npm run build
npx playwright install chromium
npm run test:e2e
RADAR_AUTH_SUPABASE_WORKDIR=/private/tmp/radar-kt3-full-stack-20261211 npm run test:auth:e2e
```

CI запускает эти же проверки на push/PR. E2E поднимает свой сервер на 3100. Smoke-тест — пример инструмента, не закрывает будущий сценарий КТ-4.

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

## Путь по курсу
Пара 1: запуск и PRODUCT. Пара 2: свои правила, спецификация/план/фича/коммит, git revert и решения. Пары 3–4: экраны и свой UI-kit. Пары 5–6: схема, CRUD, роли, RLS, аудит. Пары 7–8: сценарные тесты, PR, деплой/откат/мониторинг. Пары 9–10: LLM/evals и передача.

Не коммитить реальные .env, ключи и тестовые пароли. .env.example содержит только имена. Публикация репозитория на GitHub не заменяет деплой на Vercel. Баллы и сроки — по выданному силлабусу.
