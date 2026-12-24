export type ViewState = Record<string, string>;
export interface CommentContext {
  screenId: string;
  values: ViewState;
  scopes: Record<string, ViewState>;
}
export interface CommentAnchor {
  projectId: string;
  versionId: string;
  screenId: string;
  elementId: string;
  containerId: string | null;
  label: string;
  x: number;
  y: number;
  context: CommentContext;
}
export interface PrototypeComment {
  id: string;
  number: number;
  anchor: CommentAnchor;
  text: string;
  createdAt: string;
  updatedAt: string;
}
export interface CommentStore {
  version: 2;
  comments: PrototypeComment[];
}
export interface CommentDraft {
  anchor: CommentAnchor;
  text: string;
}
export const emptyCommentStore = (): CommentStore => ({
  version: 2,
  comments: [],
});
export type CommentCommand =
  | {
      type: "create";
      id: string;
      at: string;
      anchor: CommentAnchor;
      text: string;
    }
  | { type: "edit"; id: string; at: string; text: string }
  | { type: "delete"; id: string };
export function applyCommentCommand(
  store: CommentStore,
  command: CommentCommand,
): CommentStore {
  if (command.type === "delete") {
    if (!store.comments.some((comment) => comment.id === command.id))
      return store;
    return {
      ...store,
      comments: store.comments.filter((comment) => comment.id !== command.id),
    };
  }
  const text = command.text.trim();
  if (!text) return store;
  const current = store.comments.find((comment) => comment.id === command.id);
  if (command.type === "create") {
    if (current) return store;
    const numbers = new Set(store.comments.map((comment) => comment.number));
    const max = store.comments.reduce(
      (value, comment) => Math.max(value, comment.number),
      0,
    );
    let nextNumber = Number.isSafeInteger(max + 1) ? max + 1 : 1;
    while (numbers.has(nextNumber)) nextNumber++;
    return {
      ...store,
      comments: [
        ...store.comments,
        {
          id: command.id,
          number: nextNumber,
          anchor: structuredClone(command.anchor),
          text,
          createdAt: command.at,
          updatedAt: command.at,
        },
      ],
    };
  }
  if (!current || current.text === text) return store;
  return {
    ...store,
    comments: store.comments.map((comment) =>
      comment.id === command.id
        ? { ...comment, text, updatedAt: command.at }
        : comment,
    ),
  };
}
