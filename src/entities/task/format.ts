import { DEMO_NOW, type PatientFinance, type Task } from "./model";
import { getDueBucket, isTaskOverdue } from "./grouping";

const timeFmt = new Intl.DateTimeFormat("ru-RU", {
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Europe/Moscow",
});

const shortDateFmt = new Intl.DateTimeFormat("ru-RU", {
  day: "numeric",
  month: "short",
  timeZone: "Europe/Moscow",
});

const fullDateTimeFmt = new Intl.DateTimeFormat("ru-RU", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Europe/Moscow",
});

export function formatDueLabel(task: Task, nowIso = DEMO_NOW): string {
  if (!task.dueAt) return "Без срока";
  const date = new Date(task.dueAt);
  const time = timeFmt.format(date);

  if (isTaskOverdue(task, nowIso)) {
    const diffHours = Math.max(
      1,
      Math.round((Date.parse(nowIso) - Date.parse(task.dueAt)) / 3_600_000),
    );
    if (diffHours < 24) {
      return `Просрочено · ${diffHours} ч`;
    }
    const diffDays = Math.max(1, Math.round(diffHours / 24));
    return `Просрочено · ${diffDays} дн.`;
  }

  const bucket = getDueBucket(task, nowIso);
  if (bucket === "today") return `Сегодня, ${time}`;
  if (bucket === "tomorrow") return `Завтра, ${time}`;
  return `${shortDateFmt.format(date)}, ${time}`;
}

export function formatHistoryDate(iso: string): string {
  return fullDateTimeFmt.format(new Date(iso));
}

export function formatShortDate(iso: string): string {
  return shortDateFmt.format(new Date(iso));
}

export function formatMoney(amount: number, currency: PatientFinance["currency"]): string {
  const formatted = amount.toLocaleString("ru-RU");
  return currency === "AED" ? `${formatted} AED` : `${formatted} ₽`;
}

export function formatDemoNow(iso = DEMO_NOW): string {
  const date = new Date(iso);
  const dateText = new Intl.DateTimeFormat("ru-RU", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Europe/Moscow",
  }).format(date);
  return `${dateText} · ${timeFmt.format(date)}`;
}

export function toLocalDateTimeInputValue(iso: string | null): string {
  const target = iso ? new Date(iso) : new Date(DEMO_NOW);
  const parts = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Europe/Moscow",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  })
    .formatToParts(target)
    .reduce<Record<string, string>>((acc, part) => {
      if (part.type !== "literal") acc[part.type] = part.value;
      return acc;
    }, {});
  return `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}`;
}

export function fromLocalDateTimeInputValue(value: string): string | null {
  if (!value || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return null;
  return `${value}:00+03:00`;
}
