import type { CommentStore, PrototypeComment } from "./model";
import { isRecord, isTimestamp, isPrototypeComment } from "./validation";

export interface CommentFile {
  format: "vivi-comments";
  version: 2;
  projectId: "vivi-tasks";
  exportedAt: string;
  comments: PrototypeComment[];
}

const copyComment = (comment: PrototypeComment): PrototypeComment => ({
  id: comment.id,
  number: comment.number,
  text: comment.text,
  createdAt: comment.createdAt,
  updatedAt: comment.updatedAt,
  anchor: {
    projectId: comment.anchor.projectId,
    versionId: comment.anchor.versionId,
    screenId: comment.anchor.screenId,
    elementId: comment.anchor.elementId,
    containerId: comment.anchor.containerId,
    label: comment.anchor.label,
    x: comment.anchor.x,
    y: comment.anchor.y,
    context: {
      screenId: comment.anchor.context.screenId,
      values: { ...comment.anchor.context.values },
      scopes: Object.fromEntries(
        Object.entries(comment.anchor.context.scopes).map(([key, value]) => [
          key,
          { ...value },
        ]),
      ),
    },
  },
});

export function exportComments(
  store: CommentStore,
  exportedAt = new Date().toISOString(),
): string {
  const file: CommentFile = {
    format: "vivi-comments",
    version: 2,
    projectId: "vivi-tasks",
    exportedAt,
    comments: store.comments.map(copyComment),
  };
  return JSON.stringify(file, null, 2);
}

export function parseCommentFile(text: string): CommentFile {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    throw new Error(
      "Не удалось прочитать JSON. Выберите файл, выгруженный из комментариев.",
    );
  }
  if (
    !isRecord(value) ||
    value.format !== "vivi-comments" ||
    value.version !== 2
  )
    throw new Error(
      "Неподдерживаемый формат. Выберите JSON, выгруженный из комментариев VIVI.",
    );
  if (value.projectId !== "vivi-tasks")
    throw new Error(
      "Этот файл относится к другому проекту. Текущие комментарии не изменены.",
    );
  if (
    !isTimestamp(value.exportedAt) ||
    !Array.isArray(value.comments) ||
    !value.comments.every(isPrototypeComment)
  )
    throw new Error(
      "В файле есть некорректные комментарии или привязки. Текущие данные не изменены.",
    );
  if (
    new Set(value.comments.map((comment) => comment.id)).size !==
    value.comments.length
  )
    throw new Error(
      "В файле повторяются идентификаторы комментариев. Текущие данные не изменены.",
    );
  if (
    new Set(value.comments.map((comment) => comment.number)).size !==
    value.comments.length
  )
    throw new Error(
      "В файле повторяются номера комментариев. Текущие данные не изменены.",
    );
  return {
    format: "vivi-comments",
    version: 2,
    projectId: "vivi-tasks",
    exportedAt: value.exportedAt,
    comments: value.comments.map(copyComment),
  };
}

export function replaceComments(incoming: PrototypeComment[]): CommentStore {
  return { version: 2, comments: incoming.map(copyComment) };
}
