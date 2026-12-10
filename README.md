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
- Supabase (планируется подключение)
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

Для текущей стартовой версии база данных
и API-ключи не требуются.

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

Основная функциональность, авторизация,
база данных и ИИ-помощник находятся
на этапе разработки.
## Проверки
```text
npm run typecheck
npm test
npm run build
npx playwright install chromium
npm run test:e2e
```

CI запускает эти же проверки на push/PR. E2E поднимает свой сервер на 3100. Smoke-тест — пример инструмента, не закрывает будущий сценарий КТ-4.

## Карта
- app/page.tsx — старт; app/api/health/route.ts — серверный маршрут для Network.
- components/course-card.tsx — компонент с props для МЗ-2, не button.tsx.
- components/ui/button.tsx — локальная адаптация shadcn/ui на Radix с asChild.
- app/globals.css — токены Tailwind 4 через @theme.
- PRODUCT.md, CLAUDE.md, DESIGN.md, DECISIONS.md — заполнить под свой продукт.
- tests/unit и tests/e2e, .github/workflows/ci.yml — работающие примеры проверок.
- docs и supabase/migrations — заготовки следующей работы.

## Путь по курсу
Пара 1: запуск и PRODUCT. Пара 2: свои правила, спецификация/план/фича/коммит, git revert и решения. Пары 3–4: экраны и свой UI-kit. Пары 5–6: схема, CRUD, роли, RLS, аудит. Пары 7–8: сценарные тесты, PR, деплой/откат/мониторинг. Пары 9–10: LLM/evals и передача.

Не коммитить реальные .env, ключи и тестовые пароли. .env.example содержит только имена. Публикация репозитория на GitHub не заменяет деплой на Vercel. Баллы и сроки — по выданному силлабусу.
