import type { CommentAnchor } from "./model";

const filterTitles: Record<string, string> = {
  "filter:stage": "Этап",
  "filter:status": "Статус",
  "filter:priority": "Приоритет",
  "filter:assignee": "Исполнитель",
  "filter:clinic": "Клиника",
  "filter:direction": "Направление",
  "filter:origin": "Тип",
};

export function commentAnchorLabel(
  anchor: Pick<CommentAnchor, "elementId" | "label">,
) {
  const label = anchor.label.replace(/\s+/g, " ").trim();
  const title = filterTitles[anchor.elementId];
  if (!title || !label.startsWith(title)) return label;
  const value = label.slice(title.length).replace(/^[\s·:]+/, "");
  return value ? `${title} · ${value}` : title;
}
