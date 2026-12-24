import { useState } from "react";
import { ArrowLeft, LocateFixed, Pencil, Trash2 } from "lucide-react";
import {
  commentAnchorLabel,
  type PrototypeComment,
} from "../../entities/comment";
import { useComments } from "../../features/commenting";
export const commentDate = (value: string) =>
  new Intl.DateTimeFormat("ru-RU", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Europe/Moscow",
  }).format(new Date(value));
export const screenLabel = (comment: PrototypeComment) =>
  ({
    my: "Мои задачи",
    queue: "Общая очередь",
    overdue: "Просрочено",
    waiting: "Ждут ответа",
    all_managers: "Все менеджеры",
    review: "На проверке",
    decisions: "Требуют решения",
    team: "Задачи команды",
    shoots: "Съёмки",
    media: "Материалы",
    done: "Выполнено",
  })[comment.anchor.context.values.slice] ?? "Задачи";
export function CommentView({
  comment,
  onBack,
  onLocate,
  locationMessage,
}: {
  comment: PrototypeComment;
  onBack: () => void;
  onLocate: () => void;
  locationMessage: string;
}) {
  const { commit } = useComments();
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(comment.text);
  const [confirm, setConfirm] = useState(false);
  return (
    <div className="review-comment-detail">
      <div className="review-comment-navigation">
        <button className="review-text-button" onClick={onBack}>
          <ArrowLeft size={15} />К списку
        </button>
        <span className="review-comment-number">#{comment.number}</span>
      </div>
      <button className="review-location" onClick={onLocate}>
        <LocateFixed size={16} />
        <span>
          <b>{screenLabel(comment)}</b>
          <span>{commentAnchorLabel(comment.anchor) || "Место на макете"}</span>
        </span>
      </button>
      {locationMessage && (
        <p className="review-location-message" role="status">
          {locationMessage}
        </p>
      )}
      <article className="review-message">
        <header>
          <span>Комментарий</span>
          <div>
            <button
              className="review-icon-button"
              aria-label="Редактировать комментарий"
              title="Редактировать"
              onClick={() => {
                setText(comment.text);
                setEditing(true);
                setConfirm(false);
              }}
            >
              <Pencil size={15} />
            </button>
            <button
              className="review-icon-button"
              aria-label="Удалить комментарий"
              title="Удалить"
              onClick={() => {
                setConfirm(true);
                setEditing(false);
              }}
            >
              <Trash2 size={15} />
            </button>
          </div>
        </header>
        <time dateTime={comment.createdAt}>
          {commentDate(comment.createdAt)}
          {comment.updatedAt !== comment.createdAt ? " · изменено" : ""}
        </time>
        {editing ? (
          <form
            className="review-editor"
            onSubmit={(event) => {
              event.preventDefault();
              if (!text.trim() || text.trim() === comment.text) return;
              commit({
                type: "edit",
                id: comment.id,
                text,
                at: new Date().toISOString(),
              });
              setEditing(false);
            }}
          >
            <label>
              Текст комментария
              <textarea
                autoFocus
                aria-label="Редактировать текст комментария"
                required
                value={text}
                onChange={(event) => setText(event.target.value)}
                onKeyDown={(event) => {
                  if (
                    event.key === "Enter" &&
                    (event.ctrlKey || event.metaKey)
                  ) {
                    event.preventDefault();
                    event.currentTarget.form?.requestSubmit();
                  }
                }}
              />
            </label>
            <div className="review-form-actions">
              <button
                className="primary"
                disabled={!text.trim() || text.trim() === comment.text}
              >
                Сохранить
              </button>
              <button type="button" onClick={() => setEditing(false)}>
                Отмена
              </button>
            </div>
          </form>
        ) : (
          <p className="review-message-text">{comment.text}</p>
        )}
        {confirm && (
          <div className="review-confirm" role="alert">
            <p>Удалить этот комментарий?</p>
            <div>
              <button
                className="review-danger"
                onClick={() => {
                  commit({ type: "delete", id: comment.id });
                  onBack();
                }}
              >
                Удалить
              </button>
              <button onClick={() => setConfirm(false)}>Отмена</button>
            </div>
          </div>
        )}
      </article>
    </div>
  );
}
