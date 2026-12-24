import { useCallback, useEffect, useMemo, useState } from "react";
import { BookOpen, Plus, RotateCcw } from "lucide-react";
import {
  addTaskComment,
  canViewTask,
  changeTaskStatus,
  cloneInitialTasks,
  createManualTask,
  defaultSliceForRole,
  defaultTaskFilters,
  demoUsers,
  formatDemoNow,
  getRoleSlices,
  handleAssistantConfirm,
  handleDischargePick,
  initialPatients,
  isActiveStatus,
  reassignTask,
  roleLabels,
  roleSubtitles,
  takeFromQueue,
  taskDefinitions,
  type CreateTaskInput,
  type KanbanGrouping,
  type Task,
  type TaskFilters,
  type TaskGrouping,
  type TaskSliceId,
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
import { TaskDrawer } from "../../widgets/task-drawer";
import { TasksBoard } from "../../widgets/tasks-board";

export function TasksPage() {
  const [tasks, setTasks] = useState<Task[]>(cloneInitialTasks);
  const [userId, setUserId] = useState<string>(demoUsers[0].id);
  const [slice, setSlice] = useState<TaskSliceId>(
    defaultSliceForRole(demoUsers[0].role),
  );
  const [grouping, setGrouping] = useState<TaskGrouping>("due");
  const [kanbanGrouping, setKanbanGrouping] = useState<KanbanGrouping>("status");
  const [viewMode, setViewMode] = useState<TaskViewMode>("list");
  const [guideOpen, setGuideOpen] = useState(false);
  const [filters, setFilters] = useState<TaskFilters>({
    ...defaultTaskFilters,
  });
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  const [promptCompleteOnOpen, setPromptCompleteOnOpen] = useState(false);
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
    const timer = window.setTimeout(() => setToast(null), 3500);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const showToast = useCallback((text: string, tone: "ok" | "err" = "ok") => {
    setToast({ text, tone });
  }, []);

  const handleUserChange = useCallback((nextUserId: string) => {
    const nextUser = demoUsers.find((item) => item.id === nextUserId);
    if (!nextUser) return;
    setSelectedTaskId(null);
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
      if (outcome.notice) showToast(outcome.notice, "ok");
    },
    [showToast],
  );

  const selectedTask = useMemo(() => {
    if (!selectedTaskId) return null;
    const found = tasks.find((task) => task.id === selectedTaskId) ?? null;
    if (!found || !canViewTask(found, user, initialPatients)) return null;
    return found;
  }, [selectedTaskId, tasks, user]);

  const activeBadgeCount = useMemo(
    () =>
      tasks.filter(
        (task) =>
          canViewTask(task, user, initialPatients) &&
          isActiveStatus(task.status) &&
          (user.role === "surgeon"
            ? task.targetRole === "surgeon" || task.assigneeId === user.id
            : task.assigneeId === user.id),
      ).length,
    [tasks, user],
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
    [user.id, slice, grouping, kanbanGrouping, viewMode, guideOpen, filters, selectedTask],
  );

  useCommentScreen(screenState, (values) => {
    const restoredUser =
      demoUsers.find((item) => item.id === values.userId) ?? demoUsers[0];
    setUserId(restoredUser.id);
    const allowedSlices = new Set(
      getRoleSlices(restoredUser.role).map((item) => item.id),
    );
    const nextSlice = (values.slice as TaskSliceId) || defaultSliceForRole(restoredUser.role);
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
        candidate && canViewTask(candidate, restoredUser, initialPatients)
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

  const handleResetDemo = () => {
    setTasks(cloneInitialTasks());
    setSelectedTaskId(null);
    setCreateOpen(false);
    setFilters({ ...defaultTaskFilters });
    setSlice(defaultSliceForRole(user.role));
    showToast("Данные задач возвращены к исходному состоянию", "ok");
  };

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
            </header>

            <TasksBoard
              tasks={tasks}
              patients={initialPatients}
              user={user}
              slice={slice}
              grouping={grouping}
              kanbanGrouping={kanbanGrouping}
              viewMode={viewMode}
              filters={filters}
              selectedTaskId={selectedTask?.id ?? null}
              onSliceChange={setSlice}
              onGroupingChange={setGrouping}
              onKanbanGroupingChange={setKanbanGrouping}
              onViewModeChange={setViewMode}
              onFiltersChange={setFilters}
              onSelectTask={(taskId) => {
                setPromptCompleteOnOpen(false);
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
                setPromptCompleteOnOpen(true);
                setSelectedTaskId(taskId);
              }}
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
            key={`${selectedTask.id}:${promptCompleteOnOpen ? "complete" : "view"}`}
            task={selectedTask}
            tasks={tasks}
            patients={initialPatients}
            user={user}
            initialCompletePrompt={promptCompleteOnOpen}
            onClose={() => {
              setPromptCompleteOnOpen(false);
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
          />
        )}

        {createOpen && (
          <CreateTaskDrawer
            user={user}
            patients={initialPatients}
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
            {toast.text}
          </div>
        )}
      </div>
      <Comments />
    </AppShell>
  );
}
