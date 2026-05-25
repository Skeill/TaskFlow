# TaskFlow

Pet-проект для портфолио — Kanban-доска в духе Trello / Jira Lite.  
Акцент на **UI и клиентскую логику** (React, DnD, фильтры, онбординг).  
Серверная часть (GraphQL + Prisma) — шаг к fullstack, но не главная его часть.

- Создание досок и задач
- Drag-and-drop карточек и колонок
- Фильтрация по тегам с автодополнением
- Онбординг на демо-данных
- Тёмная тема, экспорт в JSON

## Скриншот

Демо-доска «Разработка игры»: сайдбар, колонки, карточки с приоритетами, тегами и поиском по тегам.

![Kanban-доска TaskFlow — демо «Разработка игры»](./screenshots/board.jpg)

## Что внутри (фронт)

- **React 18 + Next.js 14 (App Router)** — client components для интерактива
- **Apollo Client** — запросы, мутации, нормализация кэша
- **@dnd-kit** — drag-and-drop колонок и задач, `DragOverlay`
- **react-hook-form + Zod** — модалки с валидацией
- **driver.js** — тур по интерфейсу
- **Tailwind CSS + Lucide** — стили и иконки
- Тёмная тема, `localStorage` для раскрытия колонок, экспорт доски в JSON

> **Главный файл для code review** → `app/board/[id]/page.tsx` (Kanban, DnD, фильтры, контекстные меню)

## Бэкенд (компактный, но настоящий)

- GraphQL-эндпоинт (`/api/graphql`) через `graphql-yoga`
- Prisma + SQLite — чтобы UI работал с реальным API, а не с моками

Схема: `Board → Column → Task`. CRUD для всех сущностей, поддержка `order` и `columnId` для DnD.

## Установка и запуск

```bash
git clone https://github.com/Skeill/TaskFlow.git
cd taskflow
npm install
echo DATABASE_URL="file:./dev.db" > .env
npx prisma migrate deploy
npx prisma generate
npm run dev
```

Открыть [http://localhost:3000](http://localhost:3000)

## Демо и обучение

- При первом запуске (нет досок) — модалка с выбором: пустая доска или демо «Разработка игры» (Демо видно на скриншоте).
- Кнопка **«Обучение»** в сайдбаре создаёт/открывает демо и запускает тур по UI.
- Все демо-данные — живые записи в БД, их можно менять и удалять.

## Структура проекта (ключевые файлы)

```text
taskflow/
├── app/
│   ├── board/[id]/page.tsx      # ★ Kanban, DnD, фильтры
│   ├── page.tsx                 # Список досок, first-run
│   ├── layout.tsx               # Сайдбар + shell
│   ├── providers.tsx            # Apollo Provider
│   └── api/graphql/route.ts     # GraphQL endpoint
├── components/                  # Модалки, Sidebar
├── lib/demoBoard.ts             # Типы демо-данных
├── prisma/
│   └── schema.prisma            # Схема БД
├── screenshots/                 # Скриншоты для README
└── demo-board.json
```

## Как смотреть проект

**UI / фронт** → `app/board/[id]/page.tsx` → `components/Sidebar.tsx` → `components/CreateTaskModal.tsx`

**Fullstack** → `app/api/graphql/route.ts` → `prisma/schema.prisma`

Без кода: запустить → демо-доска → тур → перетащить задачу между колонками.
