import { useState } from "react";
import {
  AlertTriangle,
  Ban,
  CalendarClock,
  Clock,
  Lock,
  Undo2,
  UserPlus,
} from "lucide-react";
import {
  canCancelTask,
  canReassignTask,
  canReopenTask,
  canRescheduleTask,
  canTakeFromQueue,
  canViewTask,
  completeTaskWithResult,
  directionName,
  findPatient,
  flagLabels,
  formatDueLabel,
  formatHistoryDate,
  formatMoney,
  formatShortDate,
  getAssignableMembers,
  getMemberById,
  isTaskOverdue,
  maskPatientForRole,
  priorityLabels,
  stageLabels,
  statusLabels,
  taskDefinitions,
  type PatientSummary,
  type Task,
  type TaskStatus,
  type TeamMember,
  type WorkflowOutcome,
} from "../../entities/task";
import {
  TaskCancelForm,
  TaskCommentForm,
  TaskRescheduleForm,
  TaskTargetActionPanel,
} from "../../features/task-actions";
import { Drawer, InfoTooltip, Select, type SelectOption } from "../../shared/ui";

interface Props {
  task: Task;
  tasks: Task[];
  patients: PatientSummary[];
  user: TeamMember;
  initialCompletePrompt?: boolean;
  onClose: () => void;
  onOutcome: (outcome: WorkflowOutcome) => void;
  onStatusChange: (taskId: string, status: TaskStatus) => void;
  onReassign: (taskId: string, assigneeId: string | null) => void;
  onTakeFromQueue: (taskId: string) => void;
  onAddComment: (taskId: string, text: string) => void;
}

export function TaskDrawer({
  task,
  tasks,
  patients,
  user,
  initialCompletePrompt = false,
  onClose,
  onOutcome,
  onStatusChange,
  onReassign,
  onTakeFromQueue,
  onAddComment,
}: Props) {
  const [showReschedule, setShowReschedule] = useState(false);
  const [showCancel, setShowCancel] = useState(false);
  const [showCompletePrompt, setShowCompletePrompt] = useState(
    initialCompletePrompt && task.status !== "done",
  );
  const [completeResult, setCompleteResult] = useState("");

  if (!canViewTask(task, user, patients)) {
    return null;
  }

  const patient = findPatient(patients, task.patientRefId);
  const masked = maskPatientForRole(patient, user.role, task.kind);
  const assignee = getMemberById(task.assigneeId);
  const overdue = isTaskOverdue(task);
  const assignable = getAssignableMembers(task, user);
  const isInSharedQueue =
    task.assigneeId === null &&
    task.status !== "done" &&
    task.status !== "cancelled";
  const canChangeStatus =
    !isInSharedQueue &&
    task.status !== "cancelled" &&
    (task.status !== "done" || canReopenTask(task, user));

  const statusOptions: SelectOption[] = (
    ["todo", "in_progress", "waiting", "done"] as TaskStatus[]
  ).map((status) => ({
    value: status,
    label: statusLabels[status],
  }));

  const assigneeOptions: SelectOption[] = [
    ...(task.targetRole === "manager" || user.role === "surgeon"
      ? [{ value: "__queue__", label: "Общая очередь" }]
      : []),
    ...assignable.map((member) => ({
      value: member.id,
      label: member.name,
    })),
  ];

  const surgeonComment =
    typeof task.payload?.surgeonComment === "string"
      ? task.payload.surgeonComment
      : null;

  const missingItems = Array.isArray(task.payload?.missingItems)
    ? (task.payload.missingItems as string[])
    : null;

  const spItems = Array.isArray(task.payload?.spItems)
    ? (task.payload.spItems as string[])
    : null;

  const gaps = Array.isArray(task.payload?.gaps)
    ? (task.payload.gaps as string[])
    : null;

  return (
    <Drawer
      title={task.title}
      subtitle={
        <div className="drawer-badges">
          <span className="chip chip-soft">{stageLabels[task.stage]}</span>
          <span className="chip chip-muted">
            {task.origin === "auto" ? "Автоматическая" : "Ручная"}
          </span>
          <span className={`chip chip-priority-${task.priority}`}>
            {priorityLabels[task.priority]}
          </span>
          {task.isEscalation && (
            <span className="chip chip-danger">
              <AlertTriangle size={12} aria-hidden="true" />
              Эскалация
            </span>
          )}
          {task.rescheduleCount >= 2 && (
            <span className="chip chip-warning">
              Перенесена ×{task.rescheduleCount}
            </span>
          )}
        </div>
      }
      onClose={onClose}
      anchorId={`task-drawer:${task.id}`}
    >
      <div className="drawer-body">
        <div className="drawer-status-bar">
          <div className="drawer-status-field">
            <span className="heading-inline-info field-label-inline">
              Статус
              <InfoTooltip
                label="Статус задачи"
                text={taskDefinitions.statusHelp}
              />
            </span>
            {canChangeStatus ? (
              <Select
                label="Статус задачи"
                value={task.status}
                onValueChange={(value) => {
                  if (value === "done" && task.status !== "done") {
                    setShowCompletePrompt(true);
                    return;
                  }
                  setShowCompletePrompt(false);
                  onStatusChange(task.id, value as TaskStatus);
                }}
                options={statusOptions}
              />
            ) : (
              <div className="drawer-status-locked">
                <div className="drawer-status-locked-row">
                  <span className={`chip chip-status-${task.status}`}>
                    {statusLabels[task.status]}
                  </span>
                  {isInSharedQueue && canTakeFromQueue(task, user) && (
                    <button
                      type="button"
                      className="primary compact-btn"
                      onClick={() => onTakeFromQueue(task.id)}
                    >
                      <UserPlus size={14} aria-hidden="true" />
                      Взять в работу
                    </button>
                  )}
                </div>
                {isInSharedQueue && (
                  <span className="muted small-copy">
                    Возьмите задачу в работу или назначьте исполнителя, чтобы
                    менять статус
                  </span>
                )}
              </div>
            )}
          </div>
          <div className="drawer-due-field">
            <span className="field-label-text">Срок</span>
            <div className="drawer-due-value">
              <span className={`due-pill${overdue ? " is-overdue" : ""}`}>
                <Clock size={14} aria-hidden="true" />
                {formatDueLabel(task)}
              </span>
            </div>
          </div>
        </div>

        {showCompletePrompt && task.status !== "done" && (
          <div className="inline-subform complete-result-box">
            <label className="field-label">
              Результат выполнения (Обязательно *)
              <textarea
                required
                autoFocus
                placeholder="Кратко укажите, что сделано и почему задача закрывается..."
                value={completeResult}
                onChange={(event) => setCompleteResult(event.target.value)}
              />
            </label>
            <div className="action-button-row">
              <button
                type="button"
                className="primary compact-btn"
                disabled={!completeResult.trim()}
                onClick={() => {
                  const outcome = completeTaskWithResult(
                    tasks,
                    task.id,
                    completeResult,
                    user,
                  );
                  onOutcome(outcome);
                  if (outcome.ok) {
                    setCompleteResult("");
                    setShowCompletePrompt(false);
                  }
                }}
              >
                Подтвердить выполнение
              </button>
              <button
                type="button"
                onClick={() => {
                  setCompleteResult("");
                  setShowCompletePrompt(false);
                }}
              >
                Отмена
              </button>
            </div>
          </div>
        )}

        {task.description && (
          <p className="drawer-description">{task.description}</p>
        )}

        {missingItems && missingItems.length > 0 && (
          <div className="drawer-callout">
            <strong>Недостающие / просроченные анализы</strong>
            <ul className="compact-list">
              {missingItems.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </div>
        )}

        {spItems && spItems.length > 0 && (
          <div className="drawer-callout">
            <strong>Состав Surgeon’s Preference Card</strong>
            <ul className="compact-list">
              {spItems.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </div>
        )}

        {gaps && gaps.length > 0 && (
          <div className="drawer-callout">
            <strong>Пробелы подготовки к консультации</strong>
            <ul className="compact-list">
              {gaps.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </div>
        )}

        <section
          className="drawer-section"
          data-comment-anchor="drawer-context"
          data-comment-label="Контекст пациента"
        >
          <div className="heading-inline-info">
            <h3>
              {masked?.isSmmMasked
                ? "Контекст съёмки / материалов"
                : "Контекст пациента"}
            </h3>
            <InfoTooltip
              label="Контекст пациента"
              text={taskDefinitions.patientContextHelp[user.role]}
            />
          </div>
          {masked ? (
            <div className="context-card">
              <div className="context-grid">
                <div>
                  <span className="context-key">
                    {masked.isSmmMasked ? "Пациент (инициалы)" : "Пациент"}
                  </span>
                  <div className="context-val">
                    <strong>{masked.displayName}</strong>
                    {masked.patientId && (
                      <span className="patient-id-tag">{masked.patientId}</span>
                    )}
                    {!masked.isSmmMasked && masked.patientId === null && (
                      <span className="muted small-copy">
                        (без Patient ID до консультации)
                      </span>
                    )}
                  </div>
                </div>

                <div>
                  <span className="context-key">Операция</span>
                  <div className="context-val-stack">
                    <span>{masked.operationShortName}</span>
                    {masked.directionId && (
                      <span className="muted small-copy">
                        {directionName(masked.directionId)}
                      </span>
                    )}
                  </div>
                </div>

                {masked.phone && (
                  <div>
                    <span className="context-key">Телефон</span>
                    <div className="context-val">{masked.phone}</div>
                  </div>
                )}

                {masked.clinic && (
                  <div>
                    <span className="context-key">Клиника</span>
                    <div className="context-val">
                      {masked.clinic}
                      {masked.city ? `, ${masked.city}` : ""}
                    </div>
                  </div>
                )}

                {masked.operationDate && (
                  <div>
                    <span className="context-key">Дата операции</span>
                    <div className="context-val">
                      {formatShortDate(`${masked.operationDate}T12:00:00+03:00`)}
                    </div>
                  </div>
                )}

                {masked.publicationConsent && (
                  <div>
                    <span className="context-key">Публикация</span>
                    <div className="context-val">
                      {masked.publicationConsent.allowed
                        ? `Разрешена · ${masked.publicationConsent.condition ?? "Без условий"}`
                        : "Запрещена"}
                    </div>
                  </div>
                )}

                {typeof task.payload?.postOpDays === "number" && (
                  <div>
                    <span className="context-key">Срок после операции</span>
                    <div className="context-val">
                      {task.payload.postOpDays} дн.
                    </div>
                  </div>
                )}
              </div>

              {masked.flags.length > 0 && (
                <div className="context-flags">
                  {masked.flags.map((flag) => (
                    <span key={flag} className={`chip chip-flag-${flag}`}>
                      {flagLabels[flag]}
                    </span>
                  ))}
                </div>
              )}

              {masked.clientFinance && (
                <div className="finance-strip">
                  <div>
                    <span className="context-key">Стоимость</span>
                    <strong>
                      {formatMoney(
                        masked.clientFinance.total,
                        masked.clientFinance.currency,
                      )}
                    </strong>
                  </div>
                  <div>
                    <span className="context-key">Депозит</span>
                    <strong>
                      {formatMoney(
                        masked.clientFinance.deposit,
                        masked.clientFinance.currency,
                      )}
                    </strong>
                  </div>
                  <div>
                    <span className="context-key">Остаток</span>
                    <strong>
                      {formatMoney(
                        masked.clientFinance.balance,
                        masked.clientFinance.currency,
                      )}
                    </strong>
                  </div>
                </div>
              )}

              {masked.medicalSummary && (
                <div className="medical-note">
                  <span className="context-key">Медицинская сводка</span>
                  <p>{masked.medicalSummary}</p>
                </div>
              )}

              {surgeonComment && (
                <div className="medical-note">
                  <span className="context-key">Комментарий хирурга</span>
                  <p>{surgeonComment}</p>
                </div>
              )}

              {masked.surgeonPrivateNote && (
                <div className="private-note">
                  <span className="context-key">
                    <Lock size={12} aria-hidden="true" /> Приватная заметка
                    хирурга
                  </span>
                  <p>{masked.surgeonPrivateNote}</p>
                </div>
              )}
            </div>
          ) : (
            <div className="context-card muted">
              Задача без привязки к пациенту
              {user.role !== "smm" && task.clinicOverride
                ? ` · ${task.clinicOverride}`
                : ""}
            </div>
          )}
        </section>

        <section
          className="drawer-section"
          data-comment-anchor="drawer-action"
          data-comment-label="Целевое действие"
        >
          <div className="heading-inline-info">
            <h3>Целевое действие</h3>
            <InfoTooltip
              label="Целевое действие"
              text={taskDefinitions.targetActionHelp}
            />
          </div>
          <TaskTargetActionPanel
            key={task.id}
            task={task}
            tasks={tasks}
            user={user}
            onOutcome={onOutcome}
          />
        </section>

        <section
          className="drawer-section"
          data-comment-anchor="drawer-schedule"
          data-comment-label="Срок и ответственный"
        >
          <div className="heading-inline-info">
            <h3>Срок и ответственный</h3>
            <InfoTooltip
              label="Срок и ответственный"
              text={taskDefinitions.scheduleAndAssigneeHelp}
            />
          </div>
          <div className="schedule-controls">
            <div className="assignee-control">
              <span className="heading-inline-info field-label-inline">
                Исполнитель
                {task.assigneeId === null && (
                  <InfoTooltip
                    label="Общая очередь"
                    text={taskDefinitions.sharedQueueHelp}
                  />
                )}
              </span>
              {canReassignTask(task, user) ? (
                <Select
                  label="Исполнитель задачи"
                  value={task.assigneeId ?? "__queue__"}
                  onValueChange={(value) =>
                    onReassign(task.id, value === "__queue__" ? null : value)
                  }
                  options={assigneeOptions}
                />
              ) : (
                <div className="assignee-static">
                  {assignee ? assignee.name : "Общая очередь"}
                </div>
              )}
            </div>

            <div className="action-button-row">
              {canTakeFromQueue(task, user) && (
                <button
                  type="button"
                  className="primary compact-btn"
                  onClick={() => onTakeFromQueue(task.id)}
                >
                  <UserPlus size={15} aria-hidden="true" />
                  Взять в работу
                </button>
              )}
              {task.assigneeId !== null &&
                canReassignTask(task, user) &&
                (task.targetRole === "manager" || user.role === "surgeon") && (
                  <button
                    type="button"
                    onClick={() => onReassign(task.id, null)}
                  >
                    <Undo2 size={15} aria-hidden="true" />
                    Вернуть в общую очередь
                  </button>
                )}
              {canRescheduleTask(task, user) && (
                <button
                  type="button"
                  onClick={() => {
                    setShowReschedule((v) => !v);
                    setShowCancel(false);
                  }}
                >
                  <CalendarClock size={15} aria-hidden="true" />
                  Перенести срок
                </button>
              )}
              {canCancelTask(task, user) && (
                <button
                  type="button"
                  className="danger-ghost-btn"
                  onClick={() => {
                    setShowCancel((v) => !v);
                    setShowReschedule(false);
                  }}
                >
                  <Ban size={15} aria-hidden="true" />
                  Отменить задачу
                </button>
              )}
            </div>

            {showReschedule && (
              <TaskRescheduleForm
                task={task}
                tasks={tasks}
                user={user}
                onOutcome={onOutcome}
                onDone={() => setShowReschedule(false)}
              />
            )}

            {showCancel && (
              <TaskCancelForm
                task={task}
                tasks={tasks}
                user={user}
                onOutcome={onOutcome}
                onDone={() => setShowCancel(false)}
              />
            )}
          </div>
        </section>

        <section
          className="drawer-section"
          data-comment-anchor="drawer-history"
          data-comment-label="Комментарии и история"
        >
          <div className="heading-inline-info">
            <h3>Комментарии и история ({task.history.length})</h3>
            <InfoTooltip
              label="Комментарии и история"
              text={taskDefinitions.historyHelp}
            />
          </div>
          <TaskCommentForm onSubmit={(text) => onAddComment(task.id, text)} />
          <ol className="history-timeline">
            {[...task.history].reverse().map((item) => (
              <li key={item.id} className={`history-item type-${item.type}`}>
                <div className="history-item-head">
                  <strong>{item.actorName}</strong>
                  <time dateTime={item.at}>{formatHistoryDate(item.at)}</time>
                </div>
                <p>{item.summary}</p>
                {item.reason && (
                  <p className="history-reason">
                    {item.type === "action" ? "Результат" : "Причина"}:{" "}
                    {item.reason}
                  </p>
                )}
              </li>
            ))}
          </ol>
        </section>
      </div>
    </Drawer>
  );
}
