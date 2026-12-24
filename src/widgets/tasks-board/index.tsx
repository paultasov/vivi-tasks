import { useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  Inbox,
  PanelLeftClose,
  PanelLeftOpen,
  UserPlus,
} from "lucide-react";
import {
  countSlices,
  defaultTaskFilters,
  dueBucketLabels,
  filterTasks,
  findPatient,
  flagLabels,
  formatDueLabel,
  getDueBucket,
  getMemberById,
  getRoleSlices,
  groupTasks,
  isTaskOverdue,
  maskPatientForRole,
  stageLabels,
  stageOrder,
  statusLabels,
  sortTasks,
  canTakeFromQueue,
  taskDefinitions,
  type DueBucket,
  type KanbanGrouping,
  type PatientSummary,
  type Task,
  type TaskFilters,
  type TaskGrouping,
  type TaskSliceId,
  type TaskStatus,
  type TaskViewMode,
  type TeamMember,
} from "../../entities/task";
import { TaskFiltersBar, type KanbanColumnMeta } from "../../features/task-filters";
import { InfoTooltip } from "../../shared/ui";

interface Props {
  tasks: Task[];
  patients: PatientSummary[];
  user: TeamMember;
  slice: TaskSliceId;
  grouping: TaskGrouping;
  kanbanGrouping: KanbanGrouping;
  viewMode: TaskViewMode;
  filters: TaskFilters;
  selectedTaskId: string | null;
  onSliceChange: (slice: TaskSliceId) => void;
  onGroupingChange: (grouping: TaskGrouping) => void;
  onKanbanGroupingChange: (grouping: KanbanGrouping) => void;
  onViewModeChange: (viewMode: TaskViewMode) => void;
  onFiltersChange: (filters: TaskFilters) => void;
  onSelectTask: (taskId: string) => void;
  onRequestCompleteTask: (taskId: string) => void;
  onTakeFromQueue: (taskId: string) => void;
  onStatusChange: (taskId: string, status: TaskStatus) => void;
  onQuickDischargePick: (
    taskId: string,
    choice: "surgeon" | "assistant" | "self",
    assistantId: string | null,
  ) => void;
  onQuickAssistantConfirm: (taskId: string) => void;
}

export function TasksBoard({
  tasks,
  patients,
  user,
  slice,
  grouping,
  kanbanGrouping,
  viewMode,
  filters,
  selectedTaskId,
  onSliceChange,
  onGroupingChange,
  onKanbanGroupingChange,
  onViewModeChange,
  onFiltersChange,
  onSelectTask,
  onRequestCompleteTask,
  onTakeFromQueue,
  onStatusChange,
  onQuickDischargePick,
  onQuickAssistantConfirm,
}: Props) {
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});
  const [collapsedKanbanCols, setCollapsedKanbanCols] = useState<
    Record<string, boolean>
  >({});
  const [hiddenKanbanCols, setHiddenKanbanCols] = useState<string[]>([]);
  const [dragTaskId, setDragTaskId] = useState<string | null>(null);
  const [dragOverCol, setDragOverCol] = useState<string | null>(null);
  const slices = getRoleSlices(user.role);
  const sliceCounts = countSlices(tasks, user, patients);
  const filtered = filterTasks(tasks, slice, filters, user, patients);
  const groups = groupTasks(filtered, grouping, user, patients);

  const dueOrder: DueBucket[] = [
    "overdue",
    "today",
    "tomorrow",
    "this_week",
    "later",
    "no_due",
  ];

  const doneForKanban = filterTasks(
    tasks,
    "done",
    { ...filters, status: "" },
    user,
    patients,
  ).filter((task) => task.status === "done");

  const allKanbanColumns: Array<{
    id: string;
    label: string;
    dotClass: string;
    droppableStatus?: TaskStatus;
    tasks: Task[];
  }> =
    kanbanGrouping === "status"
      ? (slice === "done"
          ? (["done", "cancelled"] as TaskStatus[])
          : (["todo", "in_progress", "waiting", "done"] as TaskStatus[])
        ).map((colStatus) => ({
          id: `status:${colStatus}`,
          label: statusLabels[colStatus],
          dotClass: `status-${colStatus}`,
          droppableStatus: slice === "done" ? undefined : colStatus,
          tasks: sortTasks(
            colStatus === "done" && slice !== "done"
              ? doneForKanban
              : filtered.filter((task) => task.status === colStatus),
          ),
        }))
      : kanbanGrouping === "due"
        ? dueOrder.map((bucket) => ({
            id: `due:${bucket}`,
            label: dueBucketLabels[bucket],
            dotClass:
              bucket === "overdue"
                ? "tone-danger"
                : bucket === "today"
                  ? "tone-warning"
                  : "status-todo",
            tasks: sortTasks(
              filtered.filter((task) => getDueBucket(task) === bucket),
            ),
          }))
        : stageOrder.map((stage) => ({
            id: `stage:${stage}`,
            label: stageLabels[stage],
            dotClass: "status-todo",
            tasks: sortTasks(filtered.filter((task) => task.stage === stage)),
          }));

  const kanbanColumnMeta: KanbanColumnMeta[] = allKanbanColumns.map((col) => ({
    id: col.id,
    label: col.label,
    count: col.tasks.length,
  }));

  const visibleKanbanColumns = allKanbanColumns.filter(
    (col) => !hiddenKanbanCols.includes(col.id),
  );

  const toggleKanbanColVisibility = (colId: string) =>
    setHiddenKanbanCols((prev) =>
      prev.includes(colId)
        ? prev.filter((id) => id !== colId)
        : [...prev, colId],
    );

  const toggleKanbanColCollapse = (colId: string) =>
    setCollapsedKanbanCols((prev) => ({ ...prev, [colId]: !prev[colId] }));

  const hasFilters =
    Boolean(filters.query.trim()) ||
    Boolean(filters.stage) ||
    Boolean(filters.status) ||
    Boolean(filters.priority) ||
    Boolean(filters.assigneeId) ||
    Boolean(filters.clinic) ||
    Boolean(filters.directionId) ||
    Boolean(filters.origin);

  const toggleGroup = (id: string) =>
    setCollapsedGroups((prev) => ({ ...prev, [id]: !prev[id] }));

  return (
    <div className="tasks-board">
      <div className="slice-tabs-row">
        <div
          className="slice-tabs"
          role="tablist"
          aria-label="Срезы задач"
          data-comment-anchor="tasks-slices"
          data-comment-label="Вкладки-срезы задач"
        >
          {slices.map((item) => {
            const count = sliceCounts[item.id] ?? 0;
            const active = slice === item.id;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={active}
                className={`slice-tab${active ? " active" : ""}${item.id === "overdue" && count > 0 ? " has-alert" : ""}`}
                onClick={() => onSliceChange(item.id)}
              >
                <span>{item.label}</span>
                <span className="slice-count">{count}</span>
              </button>
            );
          })}
        </div>
        <InfoTooltip
          label="Срезы задач"
          text={taskDefinitions.slicesHelp[user.role]}
        />
      </div>

      <TaskFiltersBar
        user={user}
        filters={filters}
        grouping={grouping}
        kanbanGrouping={kanbanGrouping}
        viewMode={viewMode}
        kanbanColumns={kanbanColumnMeta}
        hiddenKanbanCols={hiddenKanbanCols}
        onFiltersChange={onFiltersChange}
        onGroupingChange={onGroupingChange}
        onKanbanGroupingChange={onKanbanGroupingChange}
        onViewModeChange={onViewModeChange}
        onToggleKanbanCol={toggleKanbanColVisibility}
        onShowAllKanbanCols={() => setHiddenKanbanCols([])}
      />

      {slice === "queue" && (
        <div className="queue-banner">
          <span>
            Неназначенные задачи команды — возьмите задачу в работу или
            назначьте исполнителя.
          </span>
          <InfoTooltip
            label="Общая очередь"
            text={taskDefinitions.sharedQueueHelp}
          />
        </div>
      )}

      {groups.length === 0 ? (
        <section
          className="tasks-empty"
          data-comment-anchor="tasks-empty"
          data-comment-label="Пустой список задач"
        >
          <Inbox size={28} aria-hidden="true" />
          <h3>Задач не найдено</h3>
          <p className="muted">
            {hasFilters
              ? "По выбранным фильтрам и поисковому запросу задач нет."
              : "В этом срезе сейчас нет задач."}
          </p>
          {hasFilters && (
            <button
              type="button"
              onClick={() => onFiltersChange({ ...defaultTaskFilters })}
            >
              Сбросить фильтры
            </button>
          )}
        </section>
      ) : viewMode === "table" ? (
        <div
          className="tasks-table-card"
          data-comment-anchor="tasks-table"
          data-comment-label="Таблица задач"
        >
          <div className="tasks-table-scroll">
            <table className="tasks-table">
              <thead>
                <tr>
                  <th>Задача</th>
                  <th>{user.role === "smm" ? "Операция" : "Пациент"}</th>
                  <th>Этап</th>
                  <th>Статус</th>
                  <th>Срок</th>
                  <th>Исполнитель</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {groups.flatMap((group) => [
                  <tr key={`group:${group.id}`} className={`table-group-row tone-${group.tone ?? "neutral"}`}>
                    <td colSpan={7}>
                      <span className="table-group-label">
                        {group.label}
                        <span className="task-group-count">{group.tasks.length}</span>
                      </span>
                    </td>
                  </tr>,
                  ...group.tasks.map((task) => {
                    const patient = findPatient(patients, task.patientRefId);
                    const masked = maskPatientForRole(
                      patient,
                      user.role,
                      task.kind,
                    );
                    const assignee = getMemberById(task.assigneeId);
                    const overdue = isTaskOverdue(task);
                    const showTake = canTakeFromQueue(task, user);
                    const isSelected = selectedTaskId === task.id;

                    return (
                      <tr
                        key={task.id}
                        className={`tasks-table-row${isSelected ? " selected" : ""}${task.status === "done" || task.status === "cancelled" ? " is-closed" : ""}`}
                        data-task-id={task.id}
                        onClick={(event) => {
                          const target = event.target as HTMLElement;
                          if (
                            target.closest(
                              "button, a, input, select, textarea, [data-comment-ui]",
                            )
                          ) {
                            return;
                          }
                          if (window.getSelection()?.toString()) return;
                          onSelectTask(task.id);
                        }}
                      >
                        <td className="table-cell-title">
                          <div className="table-title-wrap">
                            <span
                              className={`priority-dot priority-${task.priority}`}
                              aria-hidden="true"
                            />
                            <div className="table-title-stack">
                              <span className="table-task-title">
                                {task.title}
                              </span>
                              <div className="task-chips">
                                <span className="chip chip-muted">
                                  {task.origin === "auto" ? "Авто" : "Ручная"}
                                </span>
                                {task.isEscalation && (
                                  <span className="chip chip-danger">
                                    Эскалация
                                  </span>
                                )}
                                {task.rescheduleCount >= 2 && (
                                  <span className="chip chip-warning">
                                    Перенесена ×{task.rescheduleCount}
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td>
                          {masked ? (
                            <div className="table-patient-stack">
                              <strong>
                                {masked.isSmmMasked
                                  ? `${masked.displayName} · ${masked.operationShortName}`
                                  : masked.displayName}
                              </strong>
                              <span className="muted small-copy">
                                {masked.isSmmMasked
                                  ? [
                                      masked.publicationConsent?.condition,
                                      masked.clinic,
                                    ]
                                      .filter(Boolean)
                                      .join(" · ")
                                  : [
                                      masked.patientId,
                                      masked.operationShortName,
                                      masked.clinic,
                                    ]
                                      .filter(Boolean)
                                      .join(" · ")}
                              </span>
                            </div>
                          ) : (
                            <span className="muted small-copy">
                              Без пациента
                              {user.role !== "smm" && task.clinicOverride
                                ? ` · ${task.clinicOverride}`
                                : ""}
                            </span>
                          )}
                        </td>
                        <td>
                          <span className="chip chip-soft">
                            {stageLabels[task.stage]}
                          </span>
                        </td>
                        <td>
                          <span className={`chip chip-status-${task.status}`}>
                            {statusLabels[task.status]}
                          </span>
                        </td>
                        <td>
                          <span
                            className={`due-pill${overdue ? " is-overdue" : ""}`}
                          >
                            <Clock size={12} aria-hidden="true" />
                            {formatDueLabel(task)}
                          </span>
                        </td>
                        <td>
                          {assignee ? (
                            <span className="assignee-badge">
                              <span className="mini-avatar">
                                {assignee.initials}
                              </span>
                              <span>{assignee.shortName}</span>
                            </span>
                          ) : (
                            <span className="chip chip-queue">
                              Общая очередь
                            </span>
                          )}
                        </td>
                        <td className="table-cell-actions">
                          <div className="row-actions">
                            {showTake && (
                              <button
                                type="button"
                                className="quick-action-btn primary-soft"
                                onClick={() => onTakeFromQueue(task.id)}
                              >
                                Взять
                              </button>
                            )}
                            <button
                              type="button"
                              className="quick-action-btn"
                              onClick={() => onSelectTask(task.id)}
                            >
                              Открыть
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  }),
                ])}
              </tbody>
            </table>
          </div>
        </div>
      ) : viewMode === "kanban" ? (
        <div
          className="tasks-kanban-scroll"
          data-comment-anchor="tasks-kanban"
          data-comment-label="Канбан-доска задач"
        >
          <div className="tasks-kanban">
            {visibleKanbanColumns.map((col) => {
              const isCollapsed = Boolean(collapsedKanbanCols[col.id]);
              const canDrop = Boolean(col.droppableStatus);
              const isDropTarget = dragOverCol === col.id && canDrop;

              if (isCollapsed) {
                return (
                  <section
                    key={col.id}
                    className={`kanban-column is-collapsed${isDropTarget ? " is-drop-target" : ""}`}
                    data-kanban-col={col.id}
                    onDragOver={(event) => {
                      if (!canDrop) return;
                      event.preventDefault();
                      setDragOverCol(col.id);
                    }}
                    onDragLeave={() => {
                      if (dragOverCol === col.id) setDragOverCol(null);
                    }}
                    onDrop={(event) => {
                      event.preventDefault();
                      setDragOverCol(null);
                      const droppedId =
                        event.dataTransfer.getData("text/plain") || dragTaskId;
                      setDragTaskId(null);
                      if (droppedId && col.droppableStatus) {
                        if (col.droppableStatus === "done") {
                          onRequestCompleteTask(droppedId);
                        } else {
                          onStatusChange(droppedId, col.droppableStatus);
                        }
                      }
                    }}
                  >
                    <button
                      type="button"
                      className="kanban-collapsed-btn"
                      aria-label={`Развернуть столбец ${col.label}`}
                      title={`Развернуть «${col.label}»`}
                      onClick={() => toggleKanbanColCollapse(col.id)}
                    >
                      <PanelLeftOpen size={15} aria-hidden="true" />
                      <span className="task-group-count">
                        {col.tasks.length}
                      </span>
                      <span className="kanban-collapsed-title">
                        {col.label}
                      </span>
                    </button>
                  </section>
                );
              }

              return (
                <section
                  key={col.id}
                  className={`kanban-column${isDropTarget ? " is-drop-target" : ""}`}
                  data-kanban-col={col.id}
                  onDragOver={(event) => {
                    if (!canDrop) return;
                    event.preventDefault();
                    setDragOverCol(col.id);
                  }}
                  onDragLeave={() => {
                    if (dragOverCol === col.id) setDragOverCol(null);
                  }}
                  onDrop={(event) => {
                    event.preventDefault();
                    setDragOverCol(null);
                    const droppedId =
                      event.dataTransfer.getData("text/plain") || dragTaskId;
                    setDragTaskId(null);
                    if (droppedId && col.droppableStatus) {
                      onStatusChange(droppedId, col.droppableStatus);
                    }
                  }}
                >
                  <header className="kanban-column-header">
                    <span
                      className={`kanban-status-dot ${col.dotClass}`}
                      aria-hidden="true"
                    />
                    <h3 title={col.label}>{col.label}</h3>
                    <span className="task-group-count">{col.tasks.length}</span>
                    <button
                      type="button"
                      className="kanban-collapse-btn"
                      aria-label={`Свернуть столбец ${col.label}`}
                      title="Свернуть столбец"
                      onClick={() => toggleKanbanColCollapse(col.id)}
                    >
                      <PanelLeftClose size={15} aria-hidden="true" />
                    </button>
                  </header>

                  <div className="kanban-column-body">
                    {col.tasks.length === 0 ? (
                      <div className="kanban-empty">Нет задач</div>
                    ) : (
                      col.tasks.map((task) => {
                        const patient = findPatient(
                          patients,
                          task.patientRefId,
                        );
                        const masked = maskPatientForRole(
                          patient,
                          user.role,
                          task.kind,
                        );
                        const assignee = getMemberById(task.assigneeId);
                        const overdue = isTaskOverdue(task);
                        const showTake = canTakeFromQueue(task, user);
                        const isSelected = selectedTaskId === task.id;

                        return (
                          <article
                            key={task.id}
                            draggable={canDrop && task.status !== "done"}
                            onDragStart={(event) => {
                              setDragTaskId(task.id);
                              event.dataTransfer.setData("text/plain", task.id);
                              event.dataTransfer.effectAllowed = "move";
                            }}
                            onDragEnd={() => {
                              setDragTaskId(null);
                              setDragOverCol(null);
                            }}
                            className={`kanban-card priority-${task.priority}${isSelected ? " selected" : ""}${dragTaskId === task.id ? " is-dragging" : ""}`}
                            data-task-id={task.id}
                            onClick={(event) => {
                              const target = event.target as HTMLElement;
                              if (
                                target.closest(
                                  "button, a, input, select, textarea, [data-comment-ui]",
                                )
                              ) {
                                return;
                              }
                              if (window.getSelection()?.toString()) return;
                              onSelectTask(task.id);
                            }}
                          >
                            <div className="kanban-card-top">
                              <span className="chip chip-soft">
                                {kanbanGrouping === "stage"
                                  ? statusLabels[task.status]
                                  : stageLabels[task.stage]}
                              </span>
                              {task.isEscalation && (
                                <span className="chip chip-danger">
                                  Эскалация
                                </span>
                              )}
                              {task.rescheduleCount >= 2 && (
                                <span className="chip chip-warning">
                                  ×{task.rescheduleCount}
                                </span>
                              )}
                            </div>

                            <div className="kanban-card-title">
                              {task.title}
                            </div>

                            <div className="kanban-card-context">
                              {masked ? (
                                masked.isSmmMasked ? (
                                  <>
                                    <strong>{masked.displayName}</strong> ·{" "}
                                    {masked.operationShortName}
                                    {masked.publicationConsent?.condition
                                      ? ` · ${masked.publicationConsent.condition}`
                                      : ""}
                                  </>
                                ) : (
                                  <>
                                    <strong>{masked.displayName}</strong>
                                    {masked.patientId
                                      ? ` · ${masked.patientId}`
                                      : ""}
                                    <div className="muted small-copy">
                                      {masked.operationShortName}
                                    </div>
                                  </>
                                )
                              ) : (
                                <span className="muted small-copy">
                                  Без пациента
                                  {user.role !== "smm" && task.clinicOverride
                                    ? ` · ${task.clinicOverride}`
                                    : ""}
                                </span>
                              )}
                            </div>

                            {masked &&
                              !masked.isSmmMasked &&
                              masked.flags.length > 0 && (
                                <div className="task-chips">
                                  {masked.flags.map((flag) => (
                                    <span
                                      key={flag}
                                      className={`chip chip-flag-${flag}`}
                                    >
                                      {flagLabels[flag]}
                                    </span>
                                  ))}
                                </div>
                              )}

                            <div className="kanban-card-footer">
                              <span
                                className={`due-pill${overdue ? " is-overdue" : ""}`}
                              >
                                <Clock size={12} aria-hidden="true" />
                                {formatDueLabel(task)}
                              </span>
                              {assignee ? (
                                <span
                                  className="mini-avatar"
                                  title={assignee.name}
                                >
                                  {assignee.initials}
                                </span>
                              ) : (
                                showTake && (
                                  <button
                                    type="button"
                                    className="quick-action-btn primary-soft"
                                    onClick={() => onTakeFromQueue(task.id)}
                                  >
                                    Взять
                                  </button>
                                )
                              )}
                            </div>
                          </article>
                        );
                      })
                    )}
                  </div>
                </section>
              );
            })}
          </div>
        </div>
      ) : (
        <div
          className="task-groups"
          data-comment-anchor="tasks-list"
          data-comment-label="Список задач"
        >
          {groups.map((group) => {
            const isCollapsed = Boolean(collapsedGroups[group.id]);
            return (
              <section key={group.id} className="task-group">
                <div className={`task-group-header-bar tone-${group.tone ?? "neutral"}`}>
                  <button
                    type="button"
                    className={`task-group-header tone-${group.tone ?? "neutral"}`}
                    aria-expanded={!isCollapsed}
                    onClick={() => toggleGroup(group.id)}
                  >
                    {isCollapsed ? (
                      <ChevronRight size={16} aria-hidden="true" />
                    ) : (
                      <ChevronDown size={16} aria-hidden="true" />
                    )}
                    <span className="task-group-title">{group.label}</span>
                    <span className="task-group-count">{group.tasks.length}</span>
                  </button>
                  {group.id === "overdue" && (
                    <InfoTooltip
                      label="Просрочено"
                      text={taskDefinitions.overdueHelp}
                    />
                  )}
                </div>

                {!isCollapsed && (
                  <div className="task-group-rows">
                    {group.tasks.map((task) => {
                      const patient = findPatient(patients, task.patientRefId);
                      const masked = maskPatientForRole(
                        patient,
                        user.role,
                        task.kind,
                      );
                      const assignee = getMemberById(task.assigneeId);
                      const overdue = isTaskOverdue(task);
                      const showTake = canTakeFromQueue(task, user);
                      const isSelected = selectedTaskId === task.id;
                      const showInlineDischarge =
                        user.role === "surgeon" &&
                        task.kind === "DISCHARGE_PICK" &&
                        task.status !== "done" &&
                        task.status !== "cancelled";
                      const showInlineConfirm =
                        user.role === "assistant" &&
                        task.kind === "OP_CONFIRM_ASSISTANT" &&
                        task.status !== "done" &&
                        task.status !== "cancelled";

                      return (
                        <article
                          key={task.id}
                          className={`task-row priority-${task.priority}${isSelected ? " selected" : ""}${task.status === "done" || task.status === "cancelled" ? " is-closed" : ""}`}
                          data-task-id={task.id}
                          data-comment-anchor={`task:${task.id}`}
                          data-comment-label={task.title}
                          onClick={(event) => {
                            const target = event.target as HTMLElement;
                            if (
                              target.closest(
                                "button, a, input, select, textarea, [data-comment-ui]",
                              )
                            ) {
                              return;
                            }
                            if (window.getSelection()?.toString()) return;
                            onSelectTask(task.id);
                          }}
                        >
                          <span
                            className={`priority-bar priority-${task.priority}`}
                            aria-hidden="true"
                          />
                          <div className="task-row-body">
                            <div className="task-row-main">
                              <button
                                type="button"
                                className="task-title-btn"
                                onClick={() => onSelectTask(task.id)}
                              >
                                <span className="task-title-text">
                                  {task.title}
                                </span>
                              </button>
                              <div className="task-chips">
                                <span className="chip chip-muted">
                                  {task.origin === "auto" ? "Авто" : "Ручная"}
                                </span>
                                <span className={`chip chip-status-${task.status}`}>
                                  {statusLabels[task.status]}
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
                                {grouping !== "stage" && (
                                  <span className="chip chip-soft">
                                    {stageLabels[task.stage]}
                                  </span>
                                )}
                              </div>
                            </div>

                            <div className="task-context-line">
                              {masked ? (
                                masked.isSmmMasked ? (
                                  <>
                                    <strong>{masked.displayName}</strong>
                                    <span>·</span>
                                    <span>{masked.operationShortName}</span>
                                    {masked.publicationConsent?.condition && (
                                      <span className="chip chip-accent">
                                        {masked.publicationConsent.condition}
                                      </span>
                                    )}
                                    {masked.clinic && (
                                      <>
                                        <span>·</span>
                                        <span>{masked.clinic}</span>
                                      </>
                                    )}
                                  </>
                                ) : (
                                  <>
                                    <strong>{masked.displayName}</strong>
                                    {masked.patientId && (
                                      <span className="patient-id-tag">
                                        {masked.patientId}
                                      </span>
                                    )}
                                    <span>·</span>
                                    <span>{masked.operationShortName}</span>
                                    {masked.clinic && (
                                      <>
                                        <span>·</span>
                                        <span>{masked.clinic}</span>
                                      </>
                                    )}
                                    {masked.flags.map((flag) => (
                                      <span
                                        key={flag}
                                        className={`chip chip-flag-${flag}`}
                                      >
                                        {flagLabels[flag]}
                                      </span>
                                    ))}
                                  </>
                                )
                              ) : (
                                <>
                                  <span className="chip chip-soft">
                                    Без пациента
                                  </span>
                                  {user.role !== "smm" && task.clinicOverride && (
                                    <span>{task.clinicOverride}</span>
                                  )}
                                </>
                              )}
                            </div>

                            {showInlineDischarge && (
                              <div className="inline-quick-bar">
                                <button
                                  type="button"
                                  className="quick-action-btn primary-soft"
                                  onClick={() =>
                                    onQuickDischargePick(task.id, "surgeon", null)
                                  }
                                >
                                  Выписываю сам
                                </button>
                                <button
                                  type="button"
                                  className="quick-action-btn"
                                  onClick={() =>
                                    onQuickDischargePick(
                                      task.id,
                                      "assistant",
                                      "u-ast-1",
                                    )
                                  }
                                >
                                  Ассистент (Анна Кузнецова)
                                </button>
                                <button
                                  type="button"
                                  className="quick-action-btn"
                                  onClick={() =>
                                    onQuickDischargePick(task.id, "self", null)
                                  }
                                >
                                  Самостоятельно
                                </button>
                              </div>
                            )}
                          </div>

                          <div className="task-row-aside">
                            <span
                              className={`due-pill${overdue ? " is-overdue" : ""}`}
                            >
                              <Clock size={13} aria-hidden="true" />
                              {formatDueLabel(task)}
                            </span>

                            <div className="assignee-cell">
                              {assignee ? (
                                <span
                                  className="assignee-badge"
                                  title={assignee.name}
                                >
                                  <span className="mini-avatar">
                                    {assignee.initials}
                                  </span>
                                  <span className="assignee-name">
                                    {assignee.shortName}
                                  </span>
                                </span>
                              ) : (
                                <span className="heading-inline-info">
                                  <span className="chip chip-queue">
                                    Общая очередь
                                  </span>
                                  <InfoTooltip
                                    label="Общая очередь"
                                    text={taskDefinitions.sharedQueueHelp}
                                  />
                                </span>
                              )}
                            </div>

                            <div className="row-actions">
                              {showTake && (
                                <button
                                  type="button"
                                  className="quick-action-btn primary-soft"
                                  onClick={() => onTakeFromQueue(task.id)}
                                >
                                  <UserPlus size={14} aria-hidden="true" />
                                  Взять в работу
                                </button>
                              )}
                              {showInlineConfirm && (
                                <button
                                  type="button"
                                  className="quick-action-btn primary-soft"
                                  onClick={() =>
                                    onQuickAssistantConfirm(task.id)
                                  }
                                >
                                  <CheckCircle2 size={14} aria-hidden="true" />
                                  Подтвердить
                                </button>
                              )}
                              <button
                                type="button"
                                className="quick-action-btn"
                                onClick={() => onSelectTask(task.id)}
                              >
                                Открыть
                              </button>
                            </div>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                )}
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
