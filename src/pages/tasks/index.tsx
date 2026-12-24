import { useCallback, useEffect, useMemo, useState } from "react";
import * as Popover from "@radix-ui/react-popover";
import {
  Bell,
  BookOpen,
  Download,
  FileSpreadsheet,
  FileText,
  Plus,
  RotateCcw,
  X,
} from "lucide-react";
import {
  addTaskComment,
  archiveCompletedTasks,
  archiveTask,
  buildTasksCsv,
  buildTasksPrintHtml,
  canReopenTask,
  canViewTask,
  changeTaskStatus,
  cloneInitialTasks,
  createManualTask,
  defaultSlaRules,
  defaultSliceForRole,
  defaultTaskFilters,
  defaultTaskSort,
  demoUsers,
  downloadCsvFile,
  formatDemoNow,
  formatHistoryDate,
  getExportableTasks,
  getRoleSlices,
  handleAssistantConfirm,
  handleDischargePick,
  initialPatients,
  isActiveStatus,
  printHtmlAsPdf,
  reassignTask,
  roleLabels,
  roleSubtitles,
  takeFromQueue,
  taskDefinitions,
  unarchiveTask,
  updatePatientNote,
  type AppNotification,
  type CreateTaskInput,
  type KanbanGrouping,
  type PatientSummary,
  type SlaRule,
  type Task,
  type TaskFilters,
  type TaskGrouping,
  type TaskSliceId,
  type TaskSort,
  type TaskSortDir,
  type TaskSortField,
  type TaskStatus,
  type TaskViewMode,
  type WorkflowOutcome,
} from "../../entities/task";
import { useCommentScreen } from "../../features/commenting";
import { CreateTaskDrawer } from "../../features/create-task";
import { InfoTooltip } from "../../shared/ui";
import { AppShell } from "../../widgets/app-shell";
import { Comments } from "../../widgets/comments";
import { ConceptGuide } from "../../widgets/concept-guide";
import {
  TaskDrawer,
  type DrawerInitialPrompt,
} from "../../widgets/task-drawer";
import { TasksBoard } from "../../widgets/tasks-board";

const cloneInitialPatients = (): PatientSummary[] =>
  initialPatients.map((patient) => ({
    ...patient,
    flags: [...patient.flags],
    assignedAssistantIds: [...patient.assignedAssistantIds],
    publicationConsent: { ...patient.publicationConsent },
    clientFinance: patient.clientFinance
      ? { ...patient.clientFinance }
      : undefined,
  }));

export function TasksPage() {
  const [tasks, setTasks] = useState<Task[]>(cloneInitialTasks);
  const [patients, setPatients] = useState<PatientSummary[]>(
    cloneInitialPatients,
  );
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [slaRules, setSlaRules] = useState<SlaRule[]>(() =>
    defaultSlaRules.map((rule) => ({ ...rule })),
  );
  const [bellTab, setBellTab] = useState<"inbox" | "sla">("inbox");
  const [exportIncludeArchived, setExportIncludeArchived] = useState(false);
  const [userId, setUserId] = useState<string>(demoUsers[0].id);
  const [slice, setSlice] = useState<TaskSliceId>(
    defaultSliceForRole(demoUsers[0].role),
  );
  const [grouping, setGrouping] = useState<TaskGrouping>("due");
  const [kanbanGrouping, setKanbanGrouping] =
    useState<KanbanGrouping>("status");
  const [viewMode, setViewMode] = useState<TaskViewMode>("list");
  const [sort, setSort] = useState<TaskSort>({ ...defaultTaskSort });
  const [guideOpen, setGuideOpen] = useState(false);
  const [filters, setFilters] = useState<TaskFilters>({
    ...defaultTaskFilters,
  });
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  const [drawerPrompt, setDrawerPrompt] = useState<DrawerInitialPrompt>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [toast, setToast] = useState<{ text: string; tone: "ok" | "err" } | null>(
    null,
  );

  const user = useMemo(
    () => demoUsers.find((item) => item.id === userId) ?? demoUsers[0],
    [userId],
  );

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 5500);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const showToast = useCallback((text: string, tone: "ok" | "err" = "ok") => {
    setToast({ text, tone });
  }, []);

  const handleUserChange = useCallback((nextUserId: string) => {
    const nextUser = demoUsers.find((item) => item.id === nextUserId);
    if (!nextUser) return;
    setSelectedTaskId(null);
    setDrawerPrompt(null);
    setCreateOpen(false);
    setUserId(nextUser.id);
    setSlice(defaultSliceForRole(nextUser.role));
    setFilters({ ...defaultTaskFilters });
  }, []);

  const applyOutcome = useCallback(
    (outcome: WorkflowOutcome) => {
      if (!outcome.ok) {
        showToast(outcome.error, "err");
        return;
      }
      setTasks(outcome.tasks);
      if (outcome.notifications && outcome.notifications.length > 0) {
        setNotifications((prev) => [...outcome.notifications!, ...prev]);
      }
      if (outcome.notice) showToast(outcome.notice, "ok");
    },
    [showToast],
  );

  const userNotifications = useMemo(
    () =>
      notifications.filter((item) =>
        item.recipientId
          ? item.recipientId === user.id
          : item.recipientRole === user.role,
      ),
    [notifications, user.id, user.role],
  );

  const unreadNotificationsCount = useMemo(
    () => userNotifications.filter((item) => !item.read).length,
    [userNotifications],
  );

  const selectedTask = useMemo(() => {
    if (!selectedTaskId) return null;
    const found = tasks.find((task) => task.id === selectedTaskId) ?? null;
    if (!found || !canViewTask(found, user, patients)) return null;
    return found;
  }, [selectedTaskId, tasks, user, patients]);

  const activeBadgeCount = useMemo(
    () =>
      tasks.filter(
        (task) =>
          !task.archived &&
          canViewTask(task, user, patients) &&
          isActiveStatus(task.status) &&
          (user.role === "surgeon"
            ? task.targetRole === "surgeon" || task.assigneeId === user.id
            : task.assigneeId === user.id),
      ).length,
    [tasks, user, patients],
  );

  const screenState = useMemo(
    () => ({
      screenId: "tasks",
      values: {
        userId: user.id,
        slice,
        grouping,
        kanbanGrouping,
        viewMode,
        sortField: sort.field,
        sortDir: sort.dir,
        guideOpen: String(guideOpen),
        query: filters.query,
        stage: filters.stage,
        status: filters.status,
        priority: filters.priority,
        assigneeId: filters.assigneeId,
        clinic: filters.clinic,
        directionId: filters.directionId,
        origin: filters.origin,
        taskId: selectedTask ? selectedTask.id : "",
      },
    }),
    [
      user.id,
      slice,
      grouping,
      kanbanGrouping,
      viewMode,
      sort.field,
      sort.dir,
      guideOpen,
      filters,
      selectedTask,
    ],
  );

  useCommentScreen(screenState, (values) => {
    const restoredUser =
      demoUsers.find((item) => item.id === values.userId) ?? demoUsers[0];
    setUserId(restoredUser.id);
    const allowedSlices = new Set(
      getRoleSlices(restoredUser.role).map((item) => item.id),
    );
    const nextSlice =
      (values.slice as TaskSliceId) || defaultSliceForRole(restoredUser.role);
    setSlice(
      allowedSlices.has(nextSlice)
        ? nextSlice
        : defaultSliceForRole(restoredUser.role),
    );
    if (
      values.grouping === "due" ||
      values.grouping === "patient" ||
      values.grouping === "stage"
    ) {
      setGrouping(values.grouping);
    }
    if (
      values.viewMode === "list" ||
      values.viewMode === "table" ||
      values.viewMode === "kanban"
    ) {
      setViewMode(values.viewMode);
    }
    if (
      values.kanbanGrouping === "status" ||
      values.kanbanGrouping === "due" ||
      values.kanbanGrouping === "stage"
    ) {
      setKanbanGrouping(values.kanbanGrouping);
    }
    if (values.sortField) {
      setSort({
        field: values.sortField as TaskSortField,
        dir: values.sortDir === "desc" ? ("desc" as TaskSortDir) : "asc",
      });
    }
    setGuideOpen(values.guideOpen === "true");
    setFilters({
      query: values.query ?? "",
      stage: (values.stage as TaskFilters["stage"]) ?? "",
      status: (values.status as TaskFilters["status"]) ?? "",
      priority: (values.priority as TaskFilters["priority"]) ?? "",
      assigneeId: values.assigneeId ?? "",
      clinic:
        restoredUser.role === "smm"
          ? ""
          : ((values.clinic as TaskFilters["clinic"]) ?? ""),
      directionId: values.directionId ?? "",
      origin: (values.origin as TaskFilters["origin"]) ?? "",
    });
    const candidateId = values.taskId || null;
    if (candidateId) {
      const candidate = tasks.find((task) => task.id === candidateId) ?? null;
      setSelectedTaskId(
        candidate && canViewTask(candidate, restoredUser, patients)
          ? candidate.id
          : null,
      );
    } else {
      setSelectedTaskId(null);
    }
  });

  const handleCreateTask = (input: CreateTaskInput) => {
    applyOutcome(createManualTask(tasks, input, user));
  };

  const handleUpdatePatientNote = (
    patientId: string,
    taskId: string,
    field: "medicalSummary" | "surgeonPrivateNote",
    value: string,
  ) => {
    const res = updatePatientNote(
      patients,
      tasks,
      patientId,
      taskId,
      field,
      value,
      user,
    );
    if (!res.ok) {
      showToast(res.error, "err");
      return;
    }
    setPatients(res.patients);
    setTasks(res.tasks);
    showToast(res.notice, "ok");
  };

  const handleExportCsv = () => {
    const exportTasks = getExportableTasks(
      tasks,
      patients,
      user,
      exportIncludeArchived,
    );
    const csv = buildTasksCsv(exportTasks, patients, user);
    const scope = user.role === "surgeon" ? "team" : user.role;
    downloadCsvFile(`vivi-tasks-${scope}.csv`, csv);
    showToast(`Выгружен CSV (${exportTasks.length} задач)`, "ok");
  };

  const handleExportPdf = () => {
    const exportTasks = getExportableTasks(
      tasks,
      patients,
      user,
      exportIncludeArchived,
    );
    const title =
      user.role === "surgeon" ? "Задачи команды" : `Задачи · ${user.name}`;
    const html = buildTasksPrintHtml(exportTasks, patients, user, title);
    printHtmlAsPdf(html);
    showToast(`Сформирован PDF (${exportTasks.length} задач)`, "ok");
  };

  const handleResetDemo = () => {
    setTasks(cloneInitialTasks());
    setPatients(cloneInitialPatients());
    setNotifications([]);
    setSlaRules(defaultSlaRules.map((rule) => ({ ...rule })));
    setSelectedTaskId(null);
    setDrawerPrompt(null);
    setCreateOpen(false);
    setFilters({ ...defaultTaskFilters });
    setSort({ ...defaultTaskSort });
    setSlice(defaultSliceForRole(user.role));
    showToast("Данные задач возвращены к исходному состоянию", "ok");
  };

  const exportScopeLabel =
    user.role === "surgeon" ? "задачи всей команды" : "мои задачи";

  return (
    <AppShell tasksBadgeCount={activeBadgeCount}>
      <div className="tasks-page-shell">
        <div
          className="demo-bar"
          data-comment-anchor="demo-bar"
          data-comment-label="Панель выбора роли и даты среза"
        >
          <div className="demo-bar-meta">
            <span className="demo-date-pill">{formatDemoNow()}</span>
            <InfoTooltip
              label="Опорная дата среза"
              text={taskDefinitions.demoDateHelp}
            />
          </div>
          <div
            className="role-switcher"
            role="group"
            aria-label="Переключатель пользователя и роли"
          >
            {demoUsers.map((member) => {
              const active = member.id === user.id;
              return (
                <button
                  key={member.id}
                  type="button"
                  aria-pressed={active}
                  className={`role-pill${active ? " active" : ""}`}
                  onClick={() => handleUserChange(member.id)}
                >
                  <span className="role-pill-role">
                    {roleLabels[member.role]}
                  </span>
                  <span className="role-pill-name">{member.shortName}</span>
                </button>
              );
            })}
          </div>
          <div className="demo-bar-actions">
            <button
              type="button"
              className={`guide-trigger-btn${guideOpen ? " active" : ""}`}
              onClick={() => setGuideOpen((v) => !v)}
            >
              <BookOpen size={14} aria-hidden="true" />
              {guideOpen ? "К задачам" : "Почитай перед просмотром"}
            </button>
            <button
              type="button"
              className="demo-reset-btn"
              onClick={handleResetDemo}
            >
              <RotateCcw size={14} aria-hidden="true" />
              Сбросить демо
            </button>
          </div>
        </div>

        {guideOpen ? (
          <ConceptGuide onBack={() => setGuideOpen(false)} />
        ) : (
          <>
            <header
              className="tasks-header"
              data-comment-anchor="tasks-header"
              data-comment-label="Шапка раздела Задачи"
            >
              <div className="tasks-header-title">
                <div className="heading-inline-info">
                  <h1>Задачи</h1>
                  <InfoTooltip
                    label="Раздел Задачи"
                    text={`${taskDefinitions.sectionOverview}\n\n${taskDefinitions.roleScope[user.role]}`}
                  />
                </div>
                <p className="muted">{roleSubtitles[user.role]}</p>
              </div>
              <div className="tasks-header-actions">
                <Popover.Root>
                  <Popover.Trigger asChild>
                    <button
                      type="button"
                      className="header-secondary-btn bell-trigger-btn"
                      aria-label="Уведомления и сроки автозадач"
                      data-comment-anchor="notifications-bell"
                      data-comment-label="Уведомления и SLA"
                    >
                      <Bell size={16} aria-hidden="true" />
                      <span>Уведомления</span>
                      {unreadNotificationsCount > 0 && (
                        <span className="bell-unread-badge">
                          {unreadNotificationsCount}
                        </span>
                      )}
                    </button>
                  </Popover.Trigger>
                  <Popover.Portal>
                    <Popover.Content
                      className="notifications-popover"
                      align="end"
                      sideOffset={8}
                      collisionPadding={12}
                    >
                      <div className="notifications-popover-head">
                        <div className="segmented-control compact">
                          <button
                            type="button"
                            className={bellTab === "inbox" ? "active" : ""}
                            onClick={() => setBellTab("inbox")}
                          >
                            События ({userNotifications.length})
                          </button>
                          <button
                            type="button"
                            className={bellTab === "sla" ? "active" : ""}
                            onClick={() => setBellTab("sla")}
                          >
                            Сроки автозадач
                          </button>
                        </div>
                        <InfoTooltip
                          label="Уведомления и SLA"
                          text={taskDefinitions.notificationsHelp}
                        />
                      </div>

                      {bellTab === "inbox" ? (
                        <div className="notifications-list">
                          {unreadNotificationsCount > 0 && (
                            <button
                              type="button"
                              className="text-link-btn mark-all-read-btn"
                              onClick={() =>
                                setNotifications((prev) =>
                                  prev.map((item) =>
                                    item.recipientId === user.id ||
                                    (!item.recipientId &&
                                      item.recipientRole === user.role)
                                      ? { ...item, read: true }
                                      : item,
                                  ),
                                )
                              }
                            >
                              Отметить все прочитанными
                            </button>
                          )}
                          {userNotifications.length === 0 ? (
                            <p className="muted small-copy notifications-empty">
                              Новых уведомлений для роли «
                              {roleLabels[user.role]}» пока нет. Выполните
                              действие или каскад в другой роли — уведомление
                              появится здесь.
                            </p>
                          ) : (
                            userNotifications.map((item) => (
                              <button
                                key={item.id}
                                type="button"
                                className={`notification-row${item.read ? "" : " is-unread"}`}
                                onClick={() => {
                                  setNotifications((prev) =>
                                    prev.map((n) =>
                                      n.id === item.id
                                        ? { ...n, read: true }
                                        : n,
                                    ),
                                  );
                                  if (item.taskId) {
                                    const found = tasks.find(
                                      (t) => t.id === item.taskId,
                                    );
                                    if (
                                      found &&
                                      canViewTask(found, user, patients)
                                    ) {
                                      setDrawerPrompt(null);
                                      setSelectedTaskId(found.id);
                                    }
                                  }
                                }}
                              >
                                <div className="notification-row-head">
                                  <strong>{item.title}</strong>
                                  <time>{formatHistoryDate(item.at)}</time>
                                </div>
                                <span>{item.detail}</span>
                              </button>
                            ))
                          )}
                        </div>
                      ) : (
                        <div className="sla-rules-list">
                          <p className="muted small-copy">
                            {user.role === "surgeon"
                              ? "Хирург может включать и отключать правила автоматических задач и напоминаний:"
                              : "Действующие сроки автозадач и уведомлений (настраиваются хирургом):"}
                          </p>
                          {slaRules.map((rule) => (
                            <div key={rule.id} className="sla-rule-item">
                              <div className="sla-rule-head">
                                <strong>{rule.title}</strong>
                                <input
                                  type="checkbox"
                                  aria-label={rule.title}
                                  checked={rule.enabled}
                                  disabled={user.role !== "surgeon"}
                                  onChange={(event) =>
                                    setSlaRules((prev) =>
                                      prev.map((item) =>
                                        item.id === rule.id
                                          ? {
                                              ...item,
                                              enabled: event.target.checked,
                                            }
                                          : item,
                                      ),
                                    )
                                  }
                                />
                              </div>
                              <span className="muted small-copy">
                                {rule.timing} · {rule.recipient} ({rule.channel})
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </Popover.Content>
                  </Popover.Portal>
                </Popover.Root>

                <Popover.Root>
                  <Popover.Trigger asChild>
                    <button
                      type="button"
                      className="header-secondary-btn"
                      data-comment-anchor="export-tasks-trigger"
                      data-comment-label="Экспорт задач (CSV / PDF)"
                    >
                      <Download size={16} aria-hidden="true" />
                      <span>Экспорт</span>
                    </button>
                  </Popover.Trigger>
                  <Popover.Portal>
                    <Popover.Content
                      className="export-popover"
                      align="end"
                      sideOffset={8}
                      collisionPadding={12}
                    >
                      <div className="columns-popover-head">
                        <strong>Выгрузка списка задач</strong>
                      </div>
                      <p className="muted small-copy">
                        Будут выгружены {exportScopeLabel} с учётом правил
                        приватности вашей роли.
                      </p>
                      <label className="columns-popover-item">
                        <input
                          type="checkbox"
                          checked={exportIncludeArchived}
                          onChange={(event) =>
                            setExportIncludeArchived(event.target.checked)
                          }
                        />
                        <span>Включая архивные задачи</span>
                      </label>
                      <div className="export-actions-stack">
                        <button
                          type="button"
                          className="export-option-btn"
                          onClick={handleExportCsv}
                        >
                          <FileSpreadsheet size={15} aria-hidden="true" />
                          <span>Скачать CSV ({exportScopeLabel})</span>
                        </button>
                        <button
                          type="button"
                          className="export-option-btn"
                          onClick={handleExportPdf}
                        >
                          <FileText size={15} aria-hidden="true" />
                          <span>Сформировать PDF ({exportScopeLabel})</span>
                        </button>
                      </div>
                    </Popover.Content>
                  </Popover.Portal>
                </Popover.Root>

                <button
                  type="button"
                  className="primary create-task-btn"
                  data-comment-anchor="create-task-trigger"
                  data-comment-label="Кнопка Создать задачу"
                  onClick={() => setCreateOpen(true)}
                >
                  <Plus size={18} aria-hidden="true" />
                  Создать задачу
                </button>
              </div>
            </header>

            <TasksBoard
              tasks={tasks}
              patients={patients}
              user={user}
              slice={slice}
              grouping={grouping}
              kanbanGrouping={kanbanGrouping}
              viewMode={viewMode}
              sort={sort}
              filters={filters}
              selectedTaskId={selectedTask?.id ?? null}
              onSliceChange={setSlice}
              onGroupingChange={setGrouping}
              onKanbanGroupingChange={setKanbanGrouping}
              onViewModeChange={setViewMode}
              onSortChange={setSort}
              onFiltersChange={setFilters}
              onSelectTask={(taskId) => {
                setDrawerPrompt(null);
                setSelectedTaskId(taskId);
              }}
              onRequestCompleteTask={(taskId) => {
                const target = tasks.find((item) => item.id === taskId);
                if (!target) return;
                if (target.assigneeId === null) {
                  showToast(
                    "Сначала возьмите задачу в работу или назначьте исполнителя",
                    "err",
                  );
                  return;
                }
                if (target.status === "done") return;
                setDrawerPrompt({ type: "complete" });
                setSelectedTaskId(taskId);
              }}
              onRequestWaitingTask={(taskId) => {
                const target = tasks.find((item) => item.id === taskId);
                if (!target) return;
                if (target.assigneeId === null) {
                  showToast(
                    "Сначала возьмите задачу в работу или назначьте исполнителя",
                    "err",
                  );
                  return;
                }
                if (target.status === "waiting") return;
                setDrawerPrompt({ type: "waiting" });
                setSelectedTaskId(taskId);
              }}
              onRequestReopenTask={(taskId, targetStatus) => {
                const target = tasks.find((item) => item.id === taskId);
                if (!target) return;
                if (!canReopenTask(target, user)) {
                  showToast(
                    "Вернуть автоматическую задачу в работу может только хирург",
                    "err",
                  );
                  return;
                }
                setDrawerPrompt({ type: "reopen", targetStatus });
                setSelectedTaskId(taskId);
              }}
              onArchiveTask={(taskId) =>
                applyOutcome(archiveTask(tasks, taskId, user))
              }
              onArchiveAllDone={(taskIds) =>
                applyOutcome(archiveCompletedTasks(tasks, taskIds, user))
              }
              onUnarchiveTask={(taskId) =>
                applyOutcome(unarchiveTask(tasks, taskId, user))
              }
              onTakeFromQueue={(taskId) =>
                applyOutcome(takeFromQueue(tasks, taskId, user))
              }
              onStatusChange={(taskId, status) =>
                applyOutcome(changeTaskStatus(tasks, taskId, status, user))
              }
              onQuickDischargePick={(taskId, choice, assistantId) =>
                applyOutcome(
                  handleDischargePick(tasks, taskId, choice, assistantId, user),
                )
              }
              onQuickAssistantConfirm={(taskId) =>
                applyOutcome(
                  handleAssistantConfirm(tasks, taskId, "confirm", "", user),
                )
              }
            />
          </>
        )}

        {selectedTask && (
          <TaskDrawer
            key={`${selectedTask.id}:${drawerPrompt ? drawerPrompt.type : "view"}`}
            task={selectedTask}
            tasks={tasks}
            patients={patients}
            user={user}
            initialPrompt={drawerPrompt}
            onClose={() => {
              setDrawerPrompt(null);
              setSelectedTaskId(null);
            }}
            onOutcome={applyOutcome}
            onStatusChange={(taskId: string, status: TaskStatus) =>
              applyOutcome(changeTaskStatus(tasks, taskId, status, user))
            }
            onReassign={(taskId: string, assigneeId: string | null) =>
              applyOutcome(reassignTask(tasks, taskId, assigneeId, user))
            }
            onTakeFromQueue={(taskId: string) =>
              applyOutcome(takeFromQueue(tasks, taskId, user))
            }
            onAddComment={(taskId: string, text: string) =>
              applyOutcome(addTaskComment(tasks, taskId, text, user))
            }
            onArchiveTask={(taskId: string) =>
              applyOutcome(archiveTask(tasks, taskId, user))
            }
            onUnarchiveTask={(taskId: string) =>
              applyOutcome(unarchiveTask(tasks, taskId, user))
            }
            onUpdatePatientNote={handleUpdatePatientNote}
          />
        )}

        {createOpen && (
          <CreateTaskDrawer
            user={user}
            patients={patients}
            onClose={() => setCreateOpen(false)}
            onCreate={handleCreateTask}
          />
        )}

        {toast && (
          <div
            className={`tasks-toast tone-${toast.tone}`}
            role="status"
            aria-live="polite"
          >
            <span>{toast.text}</span>
            <button
              type="button"
              className="tasks-toast-close"
              aria-label="Закрыть уведомление"
              onClick={() => setToast(null)}
            >
              <X size={14} aria-hidden="true" />
            </button>
          </div>
        )}

        <Comments />
      </div>
    </AppShell>
  );
}
