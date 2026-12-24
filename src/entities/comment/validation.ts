import type {
  CommentAnchor,
  CommentDraft,
  CommentStore,
  PrototypeComment,
} from "./model";
export const isRecord = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === "object" && !Array.isArray(value);
const strings = (value: unknown): value is Record<string, string> =>
  isRecord(value) &&
  Object.values(value).every((item) => typeof item === "string");
export const isTimestamp = (value: unknown): value is string =>
  typeof value === "string" && Number.isFinite(Date.parse(value));
export function isCommentAnchor(value: unknown): value is CommentAnchor {
  return (
    isRecord(value) &&
    ["projectId", "versionId", "screenId", "elementId", "label"].every(
      (key) => typeof value[key] === "string",
    ) &&
    !!value.elementId &&
    value.projectId === "vivi-tasks" &&
    (value.containerId === null || typeof value.containerId === "string") &&
    typeof value.x === "number" &&
    Number.isFinite(value.x) &&
    value.x >= 0 &&
    value.x <= 1 &&
    typeof value.y === "number" &&
    Number.isFinite(value.y) &&
    value.y >= 0 &&
    value.y <= 1 &&
    isRecord(value.context) &&
    value.context.screenId === value.screenId &&
    strings(value.context.values) &&
    isRecord(value.context.scopes) &&
    Object.values(value.context.scopes).every(strings)
  );
}
export function isPrototypeComment(value: unknown): value is PrototypeComment {
  return (
    isRecord(value) &&
    typeof value.id === "string" &&
    !!value.id &&
    Number.isSafeInteger(value.number) &&
    Number(value.number) > 0 &&
    isCommentAnchor(value.anchor) &&
    typeof value.text === "string" &&
    !!value.text.trim() &&
    isTimestamp(value.createdAt) &&
    isTimestamp(value.updatedAt)
  );
}
export const isCommentDraft = (value: unknown): value is CommentDraft =>
  isRecord(value) &&
  isCommentAnchor(value.anchor) &&
  typeof value.text === "string";
export function isCommentStore(value: unknown): value is CommentStore {
  return (
    isRecord(value) &&
    value.version === 2 &&
    Array.isArray(value.comments) &&
    value.comments.every(isPrototypeComment) &&
    new Set(value.comments.map((comment) => comment.id)).size ===
      value.comments.length &&
    new Set(value.comments.map((comment) => comment.number)).size ===
      value.comments.length
  );
}
