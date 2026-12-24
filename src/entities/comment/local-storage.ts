import {
  emptyCommentStore,
  type CommentDraft,
  type CommentStore,
} from "./model";
import { isRecord, isCommentDraft, isCommentStore } from "./validation";

export const localCommentsKey = "vivi-tasks-review-comments-v2";

export interface LocalCommentData {
  store: CommentStore;
  draft: CommentDraft | null;
  pendingDrafts: CommentDraft[];
}

const empty = (): LocalCommentData => ({
  store: emptyCommentStore(),
  draft: null,
  pendingDrafts: [],
});

function valid(value: unknown): value is LocalCommentData {
  return (
    isRecord(value) &&
    isCommentStore(value.store) &&
    (value.draft === null || isCommentDraft(value.draft)) &&
    Array.isArray(value.pendingDrafts) &&
    value.pendingDrafts.every(isCommentDraft)
  );
}

export function loadLocalComments(): {
  data: LocalCommentData;
  error: string | null;
} {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(localCommentsKey);
    if (raw === null) return { data: empty(), error: null };
    const value: unknown = JSON.parse(raw);
    if (!valid(value)) throw new Error("Invalid local comments");
    return { data: value, error: null };
  } catch {
    if (raw) {
      try {
        localStorage.setItem(`${localCommentsKey}-recovery`, raw);
      } catch {
        return {
          data: empty(),
          error:
            "Не удалось прочитать сохранённые комментарии. Проверьте доступ к хранилищу браузера.",
        };
      }
    }
    return {
      data: empty(),
      error:
        "Не удалось прочитать сохранённые комментарии. Проверьте доступ к хранилищу браузера.",
    };
  }
}

export function saveLocalComments(data: LocalCommentData): string | null {
  try {
    localStorage.setItem(localCommentsKey, JSON.stringify(data));
    return null;
  } catch {
    return "Не удалось сохранить комментарии в браузере. Выгрузите их в JSON, чтобы не потерять изменения.";
  }
}
