# vivi-tasks

Веб-приложение для управления задачами на TypeScript и React (Vite, Feature-Sliced Design).

## Возможности

- Несколько представлений: список, таблица и канбан-доска с настройкой столбцов.
- Фильтрация, поиск, группировка и сортировка задач.
- Ролевые представления, общая очередь, история изменений и уведомления.
- Архив завершённых задач и экспорт в CSV / PDF.

## Стек

- TypeScript, React, Vite
- Radix UI, Lucide Icons
- Vitest (unit), Playwright (E2E)

## Запуск и проверка

```bash
npm ci
npm run dev
```

Тесты и сборка:

```bash
npm test
npm run build
npm run test:e2e
```
