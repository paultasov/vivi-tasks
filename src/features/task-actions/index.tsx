import { useMemo, useState } from "react";
import { CalendarClock, CheckCircle2, Ban, Search, Send } from "lucide-react";
import {
  DEMO_NOW,
  fromLocalDateTimeInputValue,
  implantCatalog,
  taskDefinitions,
  teamMembers,
  toLocalDateTimeInputValue,
  toMoscowIso,
  type Task,
  type TeamMember,
  type WorkflowOutcome,
  cancelTask,
  handleAssignAssistant,
  handleAssistantConfirm,
  handleDischargePick,
  handleLabMedDecision,
  handleLeadCallOutcome,
  handlePreferenceCardReturn,
  handleProtocolDecision,
  handleProtocolSubmit,
  handleSmmAction,
  handleStructuredAction,
  rescheduleTask,
} from "../../entities/task";
import { InfoTooltip, Select, type SelectOption } from "../../shared/ui";

interface TargetProps {
  task: Task;
  tasks: Task[];
  user: TeamMember;
  onOutcome: (outcome: WorkflowOutcome) => void;
}

function ResultSubform({
  label,
  placeholder,
  submitLabel,
  danger,
  value,
  onChange,
  onConfirm,
  onCancel,
}: {
  label: string;
  placeholder: string;
  submitLabel: string;
  danger?: boolean;
  value: string;
  onChange: (value: string) => void;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <div className="inline-subform">
      <label className="field-label">
        {label} (Обязательно *)
        <textarea
          required
          autoFocus
          placeholder={placeholder}
          value={value}
          onChange={(event) => onChange(event.target.value)}
        />
      </label>
      <div className="action-button-row">
        <button
          type="button"
          className={danger ? "danger-btn" : "primary compact-btn"}
          disabled={!value.trim()}
          onClick={onConfirm}
        >
          {submitLabel}
        </button>
        <button type="button" onClick={onCancel}>
          Отмена
        </button>
      </div>
    </div>
  );
}

export function TaskTargetActionPanel({
  task,
  tasks,
  user,
  onOutcome,
}: TargetProps) {
  const [comment, setComment] = useState("");
  const [subMode, setSubMode] = useState<string>("");
  const [callbackInput, setCallbackInput] = useState(
    toLocalDateTimeInputValue("2026-12-23T15:00:00+03:00"),
  );
  const [selectedAssistant, setSelectedAssistant] = useState("u-ast-2");
  const [permissionLevel, setPermissionLevel] = useState<1 | 2 | 3>(
    user.assistantPermissionLevel ?? 2,
  );
  const [implantSearch, setImplantSearch] = useState("");
  const [primaryImplantId, setPrimaryImplantId] = useState(
    "imp-mentor-xtra-350-mp",
  );
  const [spareImplantId, setSpareImplantId] = useState(
    "imp-mentor-xtra-325-mp",
  );
  const [implantCustomNote, setImplantCustomNote] = useState("");
  const filteredImplants = useMemo(() => {
    const q = implantSearch.trim().toLowerCase();
    if (!q) return implantCatalog;
    return implantCatalog.filter((item) =>
      `${item.brand} ${item.model} ${item.profile} ${item.volumeCc}cc`
        .toLowerCase()
        .includes(q),
    );
  }, [implantSearch]);
  const [checklist, setChecklist] = useState<
    Array<{ id: string; label: string; done: boolean }>
  >(() =>
    Array.isArray(task.payload?.checklist)
      ? (task.payload.checklist as Array<{
          id: string;
          label: string;
          done: boolean;
        }>)
      : [],
  );

  if (task.status === "done" || task.status === "cancelled") {
    const nextStep =
      typeof task.payload?.nextStepSummary === "string"
        ? task.payload.nextStepSummary
        : null;
    return (
      <div className="action-done-banner">
        <CheckCircle2 size={16} aria-hidden="true" />
        <div className="action-done-copy">
          <span>
            {task.status === "done"
              ? "Задача выполнена. Подробности зафиксированы в истории."
              : "Задача отменена."}
          </span>
          {nextStep && <small className="action-done-next">{nextStep}</small>}
        </div>
      </div>
    );
  }

  if (
    task.kind === "LEAD_NEW" ||
    task.kind === "LEAD_RETRY" ||
    task.kind === "LEAD_CALLBACK"
  ) {
    const attempt = Number(task.payload?.attempt ?? 1);
    return (
      <div className="target-action-box">
        <div className="target-action-meta">
          Попытка связи: <strong>{attempt} из 3</strong>
        </div>
        <div className="action-button-row">
          <button
            type="button"
            className="primary compact-btn"
            onClick={() => {
              setComment("");
              setSubMode(subMode === "connected" ? "" : "connected");
            }}
          >
            Дозвонились
          </button>
          <button
            type="button"
            onClick={() =>
              onOutcome(
                handleLeadCallOutcome(tasks, task.id, "no_answer", {}, user),
              )
            }
          >
            Не ответил
          </button>
          <button
            type="button"
            onClick={() => {
              setComment("");
              setSubMode(subMode === "callback" ? "" : "callback");
            }}
          >
            Перезвонить позже
          </button>
          <button
            type="button"
            className="danger-ghost-btn"
            onClick={() => {
              setComment("");
              setSubMode(subMode === "refused" ? "" : "refused");
            }}
          >
            Отказ
          </button>
        </div>

        {subMode === "connected" && (
          <ResultSubform
            label="Результат звонка"
            placeholder="Например: записана на консультацию 26.12 в 14:00, анкета отправлена"
            submitLabel="Подтвердить и закрыть"
            value={comment}
            onChange={setComment}
            onConfirm={() => {
              onOutcome(
                handleLeadCallOutcome(
                  tasks,
                  task.id,
                  "connected",
                  { comment },
                  user,
                ),
              );
              setSubMode("");
              setComment("");
            }}
            onCancel={() => {
              setSubMode("");
              setComment("");
            }}
          />
        )}

        {subMode === "callback" && (
          <div className="inline-subform">
            <label className="field-label">
              Дата и время звонка
              <input
                type="datetime-local"
                value={callbackInput}
                onChange={(event) => setCallbackInput(event.target.value)}
              />
            </label>
            <label className="field-label">
              Комментарий (Обязательно *)
              <textarea
                required
                placeholder="О чём договорились с пациентом..."
                value={comment}
                onChange={(event) => setComment(event.target.value)}
              />
            </label>
            <button
              type="button"
              className="primary compact-btn"
              disabled={!comment.trim()}
              onClick={() => {
                const iso = fromLocalDateTimeInputValue(callbackInput);
                if (!iso) return;
                onOutcome(
                  handleLeadCallOutcome(
                    tasks,
                    task.id,
                    "callback",
                    { comment, callbackAt: iso },
                    user,
                  ),
                );
              }}
            >
              Запланировать звонок
            </button>
          </div>
        )}

        {subMode === "refused" && (
          <div className="inline-subform">
            <label className="field-label">
              Причина отказа (Обязательно *)
              <textarea
                required
                placeholder="Укажите причину отказа..."
                value={comment}
                onChange={(event) => setComment(event.target.value)}
              />
            </label>
            <button
              type="button"
              className="danger-btn"
              disabled={!comment.trim()}
              onClick={() =>
                onOutcome(
                  handleLeadCallOutcome(
                    tasks,
                    task.id,
                    "refused",
                    { comment },
                    user,
                  ),
                )
              }
            >
              Закрыть как отказ
            </button>
          </div>
        )}
      </div>
    );
  }

  if (task.kind === "DISCHARGE_PICK") {
    const assistants = teamMembers.filter((m) => m.role === "assistant");
    return (
      <div className="target-action-box">
        <p className="muted small-copy">
          Выбор ответственного автоматически закроет эскалацию у менеджера и
          создаст задачу на выписку.
        </p>
        <div className="action-button-row">
          <button
            type="button"
            className="primary compact-btn"
            onClick={() =>
              onOutcome(
                handleDischargePick(tasks, task.id, "surgeon", null, user),
              )
            }
          >
            Выписываю сам
          </button>
          {assistants.map((assistant) => (
            <button
              key={assistant.id}
              type="button"
              onClick={() =>
                onOutcome(
                  handleDischargePick(
                    tasks,
                    task.id,
                    "assistant",
                    assistant.id,
                    user,
                  ),
                )
              }
            >
              Ассистент ({assistant.name})
            </button>
          ))}
          <button
            type="button"
            onClick={() =>
              onOutcome(handleDischargePick(tasks, task.id, "self", null, user))
            }
          >
            Самостоятельно
          </button>
        </div>
      </div>
    );
  }

  if (task.kind === "OP_ASSIGN_ASSISTANT") {
    const assistants = teamMembers.filter((m) => m.role === "assistant");
    return (
      <div className="target-action-box">
        <div className="assistant-picker-list">
          {assistants.map((assistant) => {
            const busyCount = tasks.filter(
              (item) =>
                item.assigneeId === assistant.id &&
                item.status !== "done" &&
                item.status !== "cancelled",
            ).length;
            return (
              <label key={assistant.id} className="radio-card">
                <input
                  type="radio"
                  name="assign-assistant"
                  checked={selectedAssistant === assistant.id}
                  onChange={() => setSelectedAssistant(assistant.id)}
                />
                <span>
                  <strong>{assistant.name}</strong>
                  <small className="muted">
                    Активных задач: {busyCount}
                  </small>
                </span>
              </label>
            );
          })}
        </div>
        <button
          type="button"
          className="primary compact-btn"
          onClick={() =>
            onOutcome(
              handleAssignAssistant(tasks, task.id, selectedAssistant, user),
            )
          }
        >
          Назначить ассистента
        </button>
      </div>
    );
  }

  if (task.kind === "OP_CONFIRM_ASSISTANT") {
    return (
      <div className="target-action-box">
        <div className="action-button-row">
          <button
            type="button"
            className="primary compact-btn"
            onClick={() => {
              setComment("");
              setSubMode(subMode === "confirm" ? "" : "confirm");
            }}
          >
            Подтвердить участие
          </button>
          <button
            type="button"
            className="danger-ghost-btn"
            onClick={() => {
              setComment("");
              setSubMode(subMode === "decline" ? "" : "decline");
            }}
          >
            Отклонить
          </button>
        </div>
        {subMode === "confirm" && (
          <ResultSubform
            label="Комментарий к подтверждению"
            placeholder="Например: слот свободен, участие подтверждаю"
            submitLabel="Подтвердить участие"
            value={comment}
            onChange={setComment}
            onConfirm={() => {
              onOutcome(
                handleAssistantConfirm(tasks, task.id, "confirm", comment, user),
              );
              setSubMode("");
              setComment("");
            }}
            onCancel={() => {
              setSubMode("");
              setComment("");
            }}
          />
        )}
        {subMode === "decline" && (
          <ResultSubform
            label="Причина отклонения"
            placeholder="Например: совпадение с другой операцией..."
            submitLabel="Отклонить и уведомить менеджера"
            danger
            value={comment}
            onChange={setComment}
            onConfirm={() => {
              onOutcome(
                handleAssistantConfirm(tasks, task.id, "decline", comment, user),
              );
              setSubMode("");
              setComment("");
            }}
            onCancel={() => {
              setSubMode("");
              setComment("");
            }}
          />
        )}
      </div>
    );
  }

  if (task.kind === "PROTOCOL_FILL" || task.kind === "EXAM_PROTOCOL_FILL") {
    const overdue48h = Boolean(task.payload?.overdue48h);
    const defaultSummary =
      typeof task.payload?.protocolSummary === "string"
        ? task.payload.protocolSummary
        : "";
    return (
      <div className="target-action-box">
        {overdue48h && (
          <div className="warning-banner">
            Срок 48 часов истёк. Заполнение после срока требует разрешения
            хирурга.
          </div>
        )}
        <label className="field-label">
          Краткая сводка протокола
          <textarea
            defaultValue={defaultSummary}
            placeholder="Ход операции / осмотра и рекомендации..."
            onChange={(event) => setComment(event.target.value)}
          />
        </label>
        <div className="heading-inline-info">
          <div className="segmented-control compact" role="group" aria-label="Уровень прав протокола">
            <button
              type="button"
              aria-pressed={permissionLevel === 2}
              className={permissionLevel === 2 ? "active" : ""}
              onClick={() => setPermissionLevel(2)}
            >
              Ур. 2 · На проверку
            </button>
            <button
              type="button"
              aria-pressed={permissionLevel === 3}
              className={permissionLevel === 3 ? "active" : ""}
              onClick={() => setPermissionLevel(3)}
            >
              Ур. 3 · Карт-бланш
            </button>
          </div>
          <InfoTooltip
            label="Уровни прав протокола"
            text={taskDefinitions.protocolLevelsHelp}
          />
        </div>
        <p className="muted small-copy">
          {permissionLevel === 3
            ? "Карт-бланш (Ур. 3): протокол утверждается сразу без ожидания хирурга и открывается пациенту."
            : "На проверку (Ур. 2): протокол уйдёт хирургу (Николай Григоряк) в срез «Требуют решения»."}
        </p>
        <div className="action-button-row">
          {overdue48h ? (
            <button
              type="button"
              className="primary compact-btn"
              onClick={() =>
                onOutcome(
                  handleProtocolSubmit(
                    tasks,
                    task.id,
                    2,
                    comment || defaultSummary,
                    user,
                  ),
                )
              }
            >
              Запросить разрешение и отправить хирургу
            </button>
          ) : (
            <button
              type="button"
              className="primary compact-btn"
              onClick={() =>
                onOutcome(
                  handleProtocolSubmit(
                    tasks,
                    task.id,
                    permissionLevel,
                    comment || defaultSummary,
                    user,
                  ),
                )
              }
            >
              {permissionLevel === 3
                ? "Утвердить (Карт-бланш)"
                : "Отправить на проверку хирургу"}
            </button>
          )}
        </div>
      </div>
    );
  }

  if (task.kind === "PROTOCOL_APPROVE") {
    const summary =
      typeof task.payload?.protocolSummary === "string"
        ? task.payload.protocolSummary
        : task.description;
    const submittedBy =
      typeof task.payload?.submittedBy === "string"
        ? task.payload.submittedBy
        : "Анна Кузнецова";
    return (
      <div className="target-action-box">
        <div className="protocol-preview">{summary}</div>
        <p className="muted small-copy">
          Утверждение откроет протокол пациенту и уведомит ассистента (
          {submittedBy}). Возврат на доработку переоткроет задачу у{" "}
          {submittedBy} с высоким приоритетом и отправит уведомление.
        </p>
        <div className="action-button-row">
          <button
            type="button"
            className="primary compact-btn"
            onClick={() => {
              setComment("");
              setSubMode(subMode === "approve" ? "" : "approve");
            }}
          >
            Утвердить протокол
          </button>
          <button
            type="button"
            className="danger-ghost-btn"
            onClick={() => {
              setComment("");
              setSubMode(subMode === "return" ? "" : "return");
            }}
          >
            Вернуть на доработку
          </button>
        </div>
        {subMode === "approve" && (
          <ResultSubform
            label="Итог утверждения"
            placeholder="Например: протокол проверен, рекомендации открыты пациентке"
            submitLabel="Утвердить протокол"
            value={comment}
            onChange={setComment}
            onConfirm={() => {
              onOutcome(
                handleProtocolDecision(tasks, task.id, "approve", comment, user),
              );
              setSubMode("");
              setComment("");
            }}
            onCancel={() => {
              setSubMode("");
              setComment("");
            }}
          />
        )}
        {subMode === "return" && (
          <ResultSubform
            label="Что исправить"
            placeholder="Уточните рекомендации или объём отёка..."
            submitLabel="Вернуть ассистенту"
            danger
            value={comment}
            onChange={setComment}
            onConfirm={() => {
              onOutcome(
                handleProtocolDecision(tasks, task.id, "return", comment, user),
              );
              setSubMode("");
              setComment("");
            }}
            onCancel={() => {
              setSubMode("");
              setComment("");
            }}
          />
        )}
      </div>
    );
  }

  if (task.kind === "LAB_MED_REVIEW") {
    const deviations = Array.isArray(task.payload?.deviations)
      ? (task.payload.deviations as string[])
      : [];
    return (
      <div className="target-action-box">
        {deviations.length > 0 && (
          <ul className="compact-list">
            {deviations.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        )}
        <div className="action-button-row">
          <button
            type="button"
            className="primary compact-btn"
            onClick={() => {
              setComment("");
              setSubMode(subMode === "approved" ? "" : "approved");
            }}
          >
            Проверено и одобрено
          </button>
          <button
            type="button"
            onClick={() => {
              setComment("");
              setSubMode(subMode === "acceptable" ? "" : "acceptable");
            }}
          >
            Отклонение допустимо
          </button>
          <button
            type="button"
            onClick={() => {
              setComment("");
              setSubMode(subMode === "retest" ? "" : "retest");
            }}
          >
            Требуется досдать
          </button>
          <button
            type="button"
            className="danger-ghost-btn"
            onClick={() => {
              setComment("");
              setSubMode(subMode === "question" ? "" : "question");
            }}
          >
            Операция под вопросом
          </button>
        </div>
        {(subMode === "approved" ||
          subMode === "acceptable" ||
          subMode === "retest" ||
          subMode === "question") && (
          <>
            {subMode === "question" && (
              <p className="muted small-copy">
                Операция получит статус «Есть медицинский вопрос», задача
                останется у вас в работе с критическим приоритетом, а менеджеру
                (Мария Соколова) автоматически создастся срочная задача
                связаться с пациентом и подготовить перенос.
              </p>
            )}
            {subMode === "retest" && (
              <p className="muted small-copy">
                Ваша задача перейдёт в «Ждёт ответа», а менеджеру (Мария
                Соколова) автоматически создастся задача запросить досдачу у
                пациента.
              </p>
            )}
            <ResultSubform
              label={
                subMode === "retest"
                  ? "Что нужно досдать"
                  : subMode === "question"
                    ? "Суть медицинского вопроса и указания менеджеру"
                    : "Медицинское заключение / комментарий"
              }
              placeholder={
                subMode === "retest"
                  ? "Например: пересдать D-димер и коагулограмму..."
                  : subMode === "question"
                    ? "Например: высокий риск при текущем D-димере — предупредить пациента о возможном переносе и записать к гематологу"
                    : "Кратко зафиксируйте клиническое решение для истории..."
              }
              submitLabel={
                subMode === "retest"
                  ? "Создать задачу менеджеру"
                  : subMode === "question"
                    ? "Отметить вопрос и уведомить менеджера"
                    : "Подтвердить решение"
              }
              danger={subMode === "question"}
              value={comment}
              onChange={setComment}
              onConfirm={() => {
                onOutcome(
                  handleLabMedDecision(
                    tasks,
                    task.id,
                    subMode as "approved" | "acceptable" | "retest" | "question",
                    comment,
                    user,
                  ),
                );
                setSubMode("");
                setComment("");
              }}
              onCancel={() => {
                setSubMode("");
                setComment("");
              }}
            />
          </>
        )}
      </div>
    );
  }

  if (task.kind === "SMM_PLAN_SHOOT") {
    return (
      <div className="target-action-box">
        <p className="muted small-copy">
          После планирования или пропуска съёмки уведомление автоматически
          получат хирург (Николай Григоряк) и менеджер (Мария Соколова).
        </p>
        <div className="action-button-row">
          <button
            type="button"
            className="primary compact-btn"
            onClick={() => {
              setComment("");
              setSubMode(subMode === "plan" ? "" : "plan");
            }}
          >
            Запланировать съёмку
          </button>
          <button
            type="button"
            onClick={() => {
              setComment("");
              setSubMode(subMode === "skip" ? "" : "skip");
            }}
          >
            Пропустить
          </button>
        </div>
        {subMode === "plan" && (
          <ResultSubform
            label="Комментарий к съёмке"
            placeholder="Например: оператор подтверждён, прибытие к 09:00"
            submitLabel="Подтвердить съёмку"
            value={comment}
            onChange={setComment}
            onConfirm={() => {
              onOutcome(
                handleSmmAction(tasks, task.id, "plan_shoot", comment, user),
              );
              setSubMode("");
              setComment("");
            }}
            onCancel={() => {
              setSubMode("");
              setComment("");
            }}
          />
        )}
        {subMode === "skip" && (
          <ResultSubform
            label="Причина пропуска"
            placeholder="Укажите причину..."
            submitLabel="Подтвердить пропуск"
            value={comment}
            onChange={setComment}
            onConfirm={() => {
              onOutcome(
                handleSmmAction(tasks, task.id, "skip_shoot", comment, user),
              );
              setSubMode("");
              setComment("");
            }}
            onCancel={() => {
              setSubMode("");
              setComment("");
            }}
          />
        )}
      </div>
    );
  }

  if (task.kind === "SMM_UPLOAD_SHOOT") {
    return (
      <div className="target-action-box">
        <label className="field-label">
          Результат загрузки / комментарий хирургу (Обязательно *)
          <textarea
            required
            placeholder="Например: загружены 12 фото и 2 видео в оригинальном качестве"
            value={comment}
            onChange={(event) => setComment(event.target.value)}
          />
        </label>
        <button
          type="button"
          className="primary compact-btn"
          disabled={!comment.trim()}
          onClick={() =>
            onOutcome(
              handleSmmAction(tasks, task.id, "upload_shoot", comment, user),
            )
          }
        >
          Загрузить материалы съёмки
        </button>
      </div>
    );
  }

  if (task.kind === "SMM_REVIEW_MEDIA") {
    return (
      <div className="target-action-box">
        <button
          type="button"
          className="primary compact-btn"
          onClick={() => {
            setComment("");
            setSubMode(subMode === "review" ? "" : "review");
          }}
        >
          Взято в работу / Скачано
        </button>
        {subMode === "review" && (
          <ResultSubform
            label="Итог разбора материалов"
            placeholder="Например: 4 файла скачаны, запланированы в контент-план"
            submitLabel="Подтвердить выполнение"
            value={comment}
            onChange={setComment}
            onConfirm={() => {
              onOutcome(
                handleSmmAction(tasks, task.id, "review_done", comment, user),
              );
              setSubMode("");
              setComment("");
            }}
            onCancel={() => {
              setSubMode("");
              setComment("");
            }}
          />
        )}
      </div>
    );
  }

  if (task.kind === "DISCHARGE_DO") {
    const allDone = checklist.length > 0 && checklist.every((item) => item.done);
    return (
      <div className="target-action-box">
        <div className="checklist-group">
          {checklist.map((item) => (
            <label key={item.id} className="checkbox-row">
              <input
                type="checkbox"
                checked={item.done}
                onChange={(event) =>
                  setChecklist((prev) =>
                    prev.map((entry) =>
                      entry.id === item.id
                        ? { ...entry, done: event.target.checked }
                        : entry,
                    ),
                  )
                }
              />
              <span>{item.label}</span>
            </label>
          ))}
        </div>
        <label className="field-label">
          Итог выписки (Обязательно *)
          <textarea
            required
            placeholder="Состояние при выписке, выданные рекомендации и дата следующего осмотра..."
            value={comment}
            onChange={(event) => setComment(event.target.value)}
          />
        </label>
        <button
          type="button"
          className="primary compact-btn"
          disabled={!allDone || !comment.trim()}
          onClick={() =>
            onOutcome(
              handleStructuredAction(
                tasks,
                task.id,
                "Выписка завершена: оформлены все 5 документов",
                { comment },
                user,
              ),
            )
          }
        >
          Завершить выписку
        </button>
      </div>
    );
  }

  if (task.kind === "OP_CHOOSE_IMPLANTS") {
    const primaryItem = implantCatalog.find((i) => i.id === primaryImplantId);
    const spareItem = implantCatalog.find((i) => i.id === spareImplantId);
    const summaryText = [
      primaryItem?.label ?? "",
      spareItem ? `(+ запас: ${spareItem.brand} ${spareItem.volumeCc}cc)` : "",
      implantCustomNote.trim(),
    ]
      .filter(Boolean)
      .join(" ");

    return (
      <div className="target-action-box">
        <div className="heading-inline-info">
          <span className="field-label-text">
            Подбор из каталога имплантов
          </span>
          <InfoTooltip
            label="Каталог имплантов"
            text={taskDefinitions.implantCatalogHelp}
          />
        </div>
        <div className="implant-search-box">
          <Search size={14} aria-hidden="true" />
          <input
            id="implant-catalog-search"
            name="implant-catalog-search"
            type="search"
            aria-label="Поиск по каталогу имплантов"
            placeholder="Поиск: Mentor, Motiva, Polytech, 325cc, High Profile..."
            value={implantSearch}
            onChange={(event) => setImplantSearch(event.target.value)}
          />
        </div>
        <div className="implant-catalog-list" role="radiogroup" aria-label="Основная пара имплантов">
          {filteredImplants.length === 0 ? (
            <div className="muted small-copy implant-empty">
              По запросу ничего не найдено — уточните бренд или объём
            </div>
          ) : (
            filteredImplants.map((item) => (
              <label key={item.id} className="radio-card implant-option-row">
                <input
                  type="radio"
                  name="primary-implant"
                  checked={primaryImplantId === item.id}
                  onChange={() => setPrimaryImplantId(item.id)}
                />
                <span>
                  <strong>
                    {item.brand} {item.model}
                  </strong>
                  <small className="muted">
                    {item.volumeCc}cc · {item.profile}
                  </small>
                </span>
              </label>
            ))
          )}
        </div>
        <div className="assignee-control">
          <span className="field-label-text">Запасная пара (опционально)</span>
          <Select
            label="Запасная пара имплантов"
            value={spareImplantId}
            onValueChange={setSpareImplantId}
            options={
              [
                { value: "", label: "Без запасной пары" },
                ...implantCatalog.map((item) => ({
                  value: item.id,
                  label: item.label,
                })),
              ] as SelectOption[]
            }
          />
        </div>
        <label className="field-label">
          Примечание (сторона / особенности, опционально)
          <input
            type="text"
            placeholder="Например: L 325cc / R 350cc при асимметрии"
            value={implantCustomNote}
            onChange={(event) => setImplantCustomNote(event.target.value)}
          />
        </label>
        <p className="muted small-copy">
          После утверждения менеджеру (Мария Соколова) автоматически создастся
          задача на заказ имплантов у поставщика.
        </p>
        <button
          type="button"
          className="primary compact-btn"
          disabled={!summaryText.trim()}
          onClick={() =>
            onOutcome(
              handleStructuredAction(
                tasks,
                task.id,
                `Выбраны импланты: ${summaryText}`,
                {
                  nextStepSummary: `Создана задача менеджеру (Мария Соколова) на заказ: ${summaryText}.`,
                  spawnManagerTask: {
                    kind: "OP_ORDER_IMPLANTS",
                    stage: "op_prep",
                    title: `Заказать импланты: ${summaryText}`,
                    description:
                      "Хирург выбрал параметры имплантов из каталога. Оформите заказ у поставщика.",
                    priority: "high",
                  },
                },
                user,
              ),
            )
          }
        >
          Утвердить и передать на заказ
        </button>
      </div>
    );
  }

  if (task.kind === "OP_SP_REVIEW") {
    return (
      <div className="target-action-box">
        <p className="muted small-copy">
          Утверждённая карточка автоматически отправляется операционной сестре
          за 24 ч и за 2 ч до операции. Если нужны правки, нажмите «Нужна
          доработка» — срочная задача уйдёт менеджеру (Мария Соколова).
        </p>
        <div className="action-button-row">
          <button
            type="button"
            className="primary compact-btn"
            onClick={() => {
              setComment("");
              setSubMode(subMode === "sp_approve" ? "" : "sp_approve");
            }}
          >
            Утвердить Surgeon’s Preference Card
          </button>
          <button
            type="button"
            className="danger-ghost-btn"
            onClick={() => {
              setComment("");
              setSubMode(subMode === "sp_return" ? "" : "sp_return");
            }}
          >
            Нужна доработка
          </button>
        </div>
        {subMode === "sp_approve" && (
          <ResultSubform
            label="Комментарий к утверждению"
            placeholder="Например: состав проверен, всё готово к операционной"
            submitLabel="Утвердить и отправить оперблоку"
            value={comment}
            onChange={setComment}
            onConfirm={() => {
              onOutcome(
                handleStructuredAction(
                  tasks,
                  task.id,
                  "Surgeon’s Preference Card утверждена",
                  {
                    comment,
                    nextStepSummary:
                      "Карточка отправлена операционной сестре и менеджеру (Мария Соколова). Повторное напоминание уйдёт за 2 часа до операции.",
                    notifyRecipients: [
                      {
                        id: "u-mgr-1",
                        role: "manager",
                        title: "Preference Card утверждена хирургом",
                        detail: `${user.name} утвердил(а) состав инструментов и имплантов: ${comment.trim()}`,
                      },
                    ],
                  },
                  user,
                ),
              );
              setSubMode("");
              setComment("");
            }}
            onCancel={() => {
              setSubMode("");
              setComment("");
            }}
          />
        )}
        {subMode === "sp_return" && (
          <ResultSubform
            label="Что нужно изменить в Preference Card"
            placeholder="Например: добавить запасной шовный материал Prolene 5-0 и ретрактор..."
            submitLabel="Отправить на доработку менеджеру"
            danger
            value={comment}
            onChange={setComment}
            onConfirm={() => {
              onOutcome(
                handlePreferenceCardReturn(tasks, task.id, comment, user),
              );
              setSubMode("");
              setComment("");
            }}
            onCancel={() => {
              setSubMode("");
              setComment("");
            }}
          />
        )}
      </div>
    );
  }

  if (task.kind === "CLINICAL_WATCH") {
    return (
      <div className="target-action-box">
        <label className="field-label">
          Отчёт о состоянии пациента (Обязательно *)
          <textarea
            required
            placeholder="Температура, жалобы, состояние швов, договорённость об осмотре..."
            value={comment}
            onChange={(event) => setComment(event.target.value)}
          />
        </label>
        <button
          type="button"
          className="primary compact-btn"
          disabled={!comment.trim()}
          onClick={() =>
            onOutcome(
              handleStructuredAction(
                tasks,
                task.id,
                "Ежедневный контроль зафиксирован (флаг остаётся активным до снятия врачом)",
                { comment },
                user,
              ),
            )
          }
        >
          Зафиксировать контроль за сегодня
        </button>
      </div>
    );
  }

  if (task.kind === "SMM_APPROVE_QUEUE") {
    return (
      <div className="target-action-box">
        <div className="action-button-row">
          <button
            type="button"
            className="primary compact-btn"
            onClick={() => {
              setComment("");
              setSubMode(subMode === "approve_smm" ? "" : "approve_smm");
            }}
          >
            Подтвердить передачу SMM
          </button>
          <button
            type="button"
            onClick={() => {
              setComment("");
              setSubMode(subMode === "skip_smm" ? "" : "skip_smm");
            }}
          >
            Пропустить
          </button>
        </div>
        {subMode === "approve_smm" && (
          <ResultSubform
            label="Комментарий для SMM"
            placeholder="Например: можно публиковать в reels с указанием срока 90 дн."
            submitLabel="Подтвердить передачу"
            value={comment}
            onChange={setComment}
            onConfirm={() => {
              onOutcome(
                handleStructuredAction(
                  tasks,
                  task.id,
                  "Передача материалов SMM подтверждена",
                  {
                    comment,
                    spawnManagerTask: {
                      kind: "SMM_REVIEW_MEDIA",
                      stage: "content_media",
                      title:
                        "Разобрать переданные хирургом материалы (3 файла · 90 дн.)",
                      description:
                        "Хирург подтвердил передачу 3 материалов из очереди.",
                      targetRole: "smm",
                      assigneeId: "u-smm-1",
                      priority: "normal",
                    },
                  },
                  user,
                ),
              );
              setSubMode("");
              setComment("");
            }}
            onCancel={() => {
              setSubMode("");
              setComment("");
            }}
          />
        )}
        {subMode === "skip_smm" && (
          <ResultSubform
            label="Причина пропуска"
            placeholder="Почему материалы не передаются SMM..."
            submitLabel="Пропустить очередь"
            value={comment}
            onChange={setComment}
            onConfirm={() => {
              onOutcome(
                handleStructuredAction(
                  tasks,
                  task.id,
                  "Очередь передачи пропущена хирургом",
                  { comment },
                  user,
                ),
              );
              setSubMode("");
              setComment("");
            }}
            onCancel={() => {
              setSubMode("");
              setComment("");
            }}
          />
        )}
      </div>
    );
  }

  const quickButtonLabel =
    task.kind === "DRESSING_CONFIRM"
      ? "Подтвердить слот перевязки"
        : task.kind === "MEDIA_DELETE_REQ"
          ? "Удалить материал"
          : task.kind === "LAB_ORG_MISSING"
            ? "Отметить анализы загруженными"
            : task.kind === "NOTIFY_FAILED"
              ? "Подтвердить ручной контакт"
              : "Отметить выполненной";

  return (
    <div className="target-action-box">
      <div className="action-button-row">
        <button
          type="button"
          className="primary compact-btn"
          onClick={() =>
            setSubMode(subMode === "complete" ? "" : "complete")
          }
        >
          {quickButtonLabel}
        </button>
        {task.kind === "MEDIA_DELETE_REQ" && (
          <button
            type="button"
            onClick={() =>
              setSubMode(subMode === "reject_delete" ? "" : "reject_delete")
            }
          >
            Отклонить запрос
          </button>
        )}
      </div>

      {subMode === "complete" && (
        <div className="inline-subform">
          <label className="field-label">
            Результат выполнения (Обязательно *)
            <textarea
              required
              autoFocus
              placeholder="Кратко укажите итог: что сделано и какой результат получен..."
              value={comment}
              onChange={(event) => setComment(event.target.value)}
            />
          </label>
          <div className="action-button-row">
            <button
              type="button"
              className="primary compact-btn"
              disabled={!comment.trim()}
              onClick={() => {
                onOutcome(
                  handleStructuredAction(
                    tasks,
                    task.id,
                    quickButtonLabel,
                    { comment },
                    user,
                  ),
                );
                setSubMode("");
                setComment("");
              }}
            >
              Подтвердить выполнение
            </button>
            <button
              type="button"
              onClick={() => {
                setSubMode("");
                setComment("");
              }}
            >
              Отмена
            </button>
          </div>
        </div>
      )}

      {subMode === "reject_delete" && (
        <div className="inline-subform">
          <label className="field-label">
            Причина отклонения (Обязательно *)
            <textarea
              required
              autoFocus
              placeholder="Почему материал нужно оставить..."
              value={comment}
              onChange={(event) => setComment(event.target.value)}
            />
          </label>
          <div className="action-button-row">
            <button
              type="button"
              disabled={!comment.trim()}
              onClick={() => {
                onOutcome(
                  handleStructuredAction(
                    tasks,
                    task.id,
                    "Запрос на удаление отклонён хирургом",
                    { comment },
                    user,
                  ),
                );
                setSubMode("");
                setComment("");
              }}
            >
              Отклонить запрос
            </button>
            <button
              type="button"
              onClick={() => {
                setSubMode("");
                setComment("");
              }}
            >
              Отмена
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export function TaskRescheduleForm({
  task,
  tasks,
  user,
  onOutcome,
  onDone,
}: {
  task: Task;
  tasks: Task[];
  user: TeamMember;
  onOutcome: (outcome: WorkflowOutcome) => void;
  onDone: () => void;
}) {
  const [dateInput, setDateInput] = useState(
    toLocalDateTimeInputValue(task.dueAt ?? DEMO_NOW),
  );
  const [reason, setReason] = useState("");

  const applyPreset = (hours?: number, presetIso?: string) => {
    const iso =
      presetIso ?? toMoscowIso(new Date(Date.parse(DEMO_NOW) + (hours ?? 2) * 3_600_000));
    setDateInput(toLocalDateTimeInputValue(iso));
  };

  return (
    <div className="inline-subform reschedule-box">
      <div className="preset-row">
        <button type="button" onClick={() => applyPreset(2)}>
          +2 часа
        </button>
        <button type="button" onClick={() => applyPreset(3)}>
          +3 часа
        </button>
        <button
          type="button"
          onClick={() => applyPreset(undefined, "2026-12-24T10:00:00+03:00")}
        >
          Завтра 10:00
        </button>
        <button
          type="button"
          onClick={() => applyPreset(undefined, "2026-12-26T10:00:00+03:00")}
        >
          +3 дня
        </button>
      </div>
      <label className="field-label">
        Новый срок
        <input
          type="datetime-local"
          value={dateInput}
          onChange={(event) => setDateInput(event.target.value)}
        />
      </label>
      <label className="field-label">
        Причина переноса (Обязательно *)
        <textarea
          required
          placeholder="Укажите причину переноса срока..."
          value={reason}
          onChange={(event) => setReason(event.target.value)}
        />
      </label>
      <div className="action-button-row">
        <button
          type="button"
          className="primary compact-btn"
          disabled={!reason.trim() || !fromLocalDateTimeInputValue(dateInput)}
          onClick={() => {
            const iso = fromLocalDateTimeInputValue(dateInput);
            if (!iso) return;
            const result = rescheduleTask(tasks, task.id, iso, reason, user);
            onOutcome(result);
            if (result.ok) onDone();
          }}
        >
          <CalendarClock size={15} aria-hidden="true" />
          Сохранить перенос
        </button>
        <button type="button" onClick={onDone}>
          Отмена
        </button>
      </div>
    </div>
  );
}

export function TaskCancelForm({
  task,
  tasks,
  user,
  onOutcome,
  onDone,
}: {
  task: Task;
  tasks: Task[];
  user: TeamMember;
  onOutcome: (outcome: WorkflowOutcome) => void;
  onDone: () => void;
}) {
  const [reason, setReason] = useState("");
  return (
    <div className="inline-subform cancel-box">
      <label className="field-label">
        Причина отмены (Обязательно *)
        <textarea
          required
          placeholder="Укажите причину отмены задачи..."
          value={reason}
          onChange={(event) => setReason(event.target.value)}
        />
      </label>
      <div className="action-button-row">
        <button
          type="button"
          className="danger-btn"
          disabled={!reason.trim()}
          onClick={() => {
            const result = cancelTask(tasks, task.id, reason, user);
            onOutcome(result);
            if (result.ok) onDone();
          }}
        >
          <Ban size={15} aria-hidden="true" />
          Отменить задачу
        </button>
        <button type="button" onClick={onDone}>
          Назад
        </button>
      </div>
    </div>
  );
}

export function TaskCommentForm({
  onSubmit,
}: {
  onSubmit: (text: string) => void;
}) {
  const [text, setText] = useState("");
  return (
    <form
      className="task-comment-form"
      onSubmit={(event) => {
        event.preventDefault();
        if (!text.trim()) return;
        onSubmit(text);
        setText("");
      }}
    >
      <textarea
        aria-label="Комментарий к задаче"
        placeholder="Добавить комментарий в историю задачи..."
        value={text}
        onChange={(event) => setText(event.target.value)}
      />
      <button
        type="submit"
        className="compact-btn"
        disabled={!text.trim()}
      >
        <Send size={14} aria-hidden="true" />
        Отправить
      </button>
    </form>
  );
}
