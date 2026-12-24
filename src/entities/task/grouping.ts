import { getMemberById, stageLabels, stageOrder, statusLabels } from "./catalog";
import {
  canViewTask,
  findPatient,
  maskPatientForRole,
  matchesTaskSearch,
} from "./permissions";
import {
  DEMO_NOW,
  type DueBucket,
  type PatientSummary,
  type Task,
  type TaskFilters,
  type TaskGrouping,
  type TaskPriority,
  type TaskSliceId,
  type TaskSort,
  type TeamMember,
  type UserRole,
} from "./model";

export interface SliceDefinition {
  id: TaskSliceId;
  label: string;
}

export interface TaskGroup {
  id: string;
  label: string;
  tone?: "danger" | "warning" | "neutral";
  tasks: Task[];
}

export const defaultTaskFilters: TaskFilters = {
  query: "",
  stage: "",
  status: "",
  priority: "",
  assigneeId: "",
  clinic: "",
  directionId: "",
  origin: "",
};

export const defaultTaskSort: TaskSort = {
  field: "default",
  dir: "asc",
};

const priorityWeight: Record<TaskPriority, number> = {
  critical: 0,
  high: 1,
  normal: 2,
};

const statusWeight: Record<Task["status"], number> = {
  todo: 0,
  in_progress: 1,
  waiting: 2,
  done: 3,
  cancelled: 4,
};

export const dueBucketLabels: Record<DueBucket, string> = {
  overdue: "Просрочено",
  today: "Сегодня",
  tomorrow: "Завтра",
  this_week: "На неделе",
  later: "Позже",
  no_due: "Без срока",
};

const dueBucketOrder: DueBucket[] = [
  "overdue",
  "today",
  "tomorrow",
  "this_week",
  "later",
  "no_due",
];

export function isActiveStatus(status: Task["status"]): boolean {
  return status === "todo" || status === "in_progress" || status === "waiting";
}

export function isTaskOverdue(task: Task, nowIso = DEMO_NOW): boolean {
  if (!isActiveStatus(task.status) || !task.dueAt) return false;
  return Date.parse(task.dueAt) < Date.parse(nowIso);
}

function moscowDayKey(iso: string): string {
  return new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Europe/Moscow",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(iso));
}

function daysDiffMoscow(targetIso: string, nowIso: string): number {
  const targetDay = Date.parse(`${moscowDayKey(targetIso)}T00:00:00Z`);
  const nowDay = Date.parse(`${moscowDayKey(nowIso)}T00:00:00Z`);
  return Math.round((targetDay - nowDay) / 86_400_000);
}

export function getDueBucket(task: Task, nowIso = DEMO_NOW): DueBucket {
  if (!task.dueAt) return "no_due";
  if (isTaskOverdue(task, nowIso)) return "overdue";
  const diff = daysDiffMoscow(task.dueAt, nowIso);
  if (diff <= 0) return "today";
  if (diff === 1) return "tomorrow";
  if (diff <= 7) return "this_week";
  return "later";
}

export function sortTasks(
  tasks: Task[],
  sort: TaskSort = defaultTaskSort,
  user?: TeamMember,
  patients: PatientSummary[] = [],
): Task[] {
  const dir = sort.dir === "desc" ? -1 : 1;

  const compareDue = (a: Task, b: Task) => {
    if (a.dueAt && b.dueAt) return Date.parse(a.dueAt) - Date.parse(b.dueAt);
    if (a.dueAt && !b.dueAt) return -1;
    if (!a.dueAt && b.dueAt) return 1;
    return 0;
  };

  const patientLabel = (task: Task) => {
    const patient = findPatient(patients, task.patientRefId);
    if (!patient) return "";
    if (user) {
      const masked = maskPatientForRole(patient, user.role, task.kind);
      return masked?.displayName ?? "";
    }
    return patient.fullName;
  };

  return [...tasks].sort((a, b) => {
    let diff = 0;
    if (sort.field === "default") {
      diff = priorityWeight[a.priority] - priorityWeight[b.priority];
      if (diff === 0) diff = compareDue(a, b);
      if (diff === 0) diff = a.id.localeCompare(b.id);
      return diff * dir;
    }
    if (sort.field === "due") {
      diff = compareDue(a, b);
    } else if (sort.field === "priority") {
      diff = priorityWeight[a.priority] - priorityWeight[b.priority];
    } else if (sort.field === "title") {
      diff = a.title.localeCompare(b.title, "ru-RU");
    } else if (sort.field === "patient") {
      diff = patientLabel(a).localeCompare(patientLabel(b), "ru-RU");
    } else if (sort.field === "stage") {
      diff = stageOrder.indexOf(a.stage) - stageOrder.indexOf(b.stage);
    } else if (sort.field === "status") {
      diff =
        statusWeight[a.status] - statusWeight[b.status] ||
        statusLabels[a.status].localeCompare(statusLabels[b.status], "ru-RU");
    } else if (sort.field === "assignee") {
      const nameA = getMemberById(a.assigneeId)?.name ?? "ЯЯЯ";
      const nameB = getMemberById(b.assigneeId)?.name ?? "ЯЯЯ";
      diff = nameA.localeCompare(nameB, "ru-RU");
    } else if (sort.field === "createdAt") {
      diff = Date.parse(a.createdAt) - Date.parse(b.createdAt);
    }

    if (diff !== 0) return diff * dir;
    return compareDue(a, b) || a.id.localeCompare(b.id);
  });
}

export function getRoleSlices(role: UserRole): SliceDefinition[] {
  if (role === "manager") {
    return [
      { id: "my", label: "Мои задачи" },
      { id: "queue", label: "Общая очередь" },
      { id: "overdue", label: "Просрочено" },
      { id: "waiting", label: "Ждут ответа" },
      { id: "all_managers", label: "Все менеджеры" },
      { id: "done", label: "Выполнено" },
      { id: "archive", label: "Архив" },
    ];
  }
  if (role === "assistant") {
    return [
      { id: "my", label: "Мои задачи" },
      { id: "overdue", label: "Просрочено" },
      { id: "review", label: "На проверке" },
      { id: "done", label: "Выполнено" },
      { id: "archive", label: "Архив" },
    ];
  }
  if (role === "surgeon") {
    return [
      { id: "decisions", label: "Требуют решения" },
      { id: "team", label: "Задачи команды" },
      { id: "queue", label: "Общая очередь" },
      { id: "overdue", label: "Просрочено" },
      { id: "done", label: "Выполнено" },
      { id: "archive", label: "Архив" },
    ];
  }
  return [
    { id: "my", label: "Мои задачи" },
    { id: "shoots", label: "Съёмки" },
    { id: "media", label: "Материалы" },
    { id: "done", label: "Выполнено" },
    { id: "archive", label: "Архив" },
  ];
}

export function defaultSliceForRole(role: UserRole): TaskSliceId {
  return role === "surgeon" ? "decisions" : "my";
}

export function matchesSlice(
  task: Task,
  slice: TaskSliceId,
  user: TeamMember,
  nowIso = DEMO_NOW,
): boolean {
  if (slice === "archive") {
    if (!task.archived) return false;
    if (user.role === "surgeon") return true;
    if (user.role === "manager") {
      return task.assigneeId === user.id || task.assigneeId === null;
    }
    return task.assigneeId === user.id;
  }

  if (task.archived) return false;

  if (slice === "done") {
    if (user.role === "manager") {
      return (
        (task.status === "done" || task.status === "cancelled") &&
        (task.assigneeId === user.id || task.assigneeId === null)
      );
    }
    if (user.role === "surgeon") {
      return task.status === "done" || task.status === "cancelled";
    }
    return (
      (task.status === "done" || task.status === "cancelled") &&
      task.assigneeId === user.id
    );
  }

  if (!isActiveStatus(task.status)) return false;

  if (slice === "my") {
    return task.assigneeId === user.id;
  }
  if (slice === "queue") {
    return task.assigneeId === null;
  }
  if (slice === "overdue") {
    if (user.role === "manager") {
      return (
        isTaskOverdue(task, nowIso) &&
        (task.assigneeId === user.id || task.assigneeId === null)
      );
    }
    return isTaskOverdue(task, nowIso);
  }
  if (slice === "waiting") {
    return (
      task.status === "waiting" &&
      (task.assigneeId === user.id || task.assigneeId === null)
    );
  }
  if (slice === "all_managers") {
    return task.targetRole === "manager";
  }
  if (slice === "review") {
    return task.assigneeId === user.id && task.status === "waiting";
  }
  if (slice === "decisions") {
    return task.targetRole === "surgeon" || task.assigneeId === user.id;
  }
  if (slice === "team") {
    return task.targetRole !== "surgeon";
  }
  if (slice === "shoots") {
    return (
      task.kind === "SMM_PLAN_SHOOT" || task.kind === "SMM_UPLOAD_SHOOT"
    );
  }
  if (slice === "media") {
    return task.kind === "SMM_REVIEW_MEDIA" || task.kind === "MANUAL";
  }
  return true;
}

export function filterTasks(
  tasks: Task[],
  slice: TaskSliceId,
  filters: TaskFilters,
  user: TeamMember,
  patients: PatientSummary[],
  nowIso = DEMO_NOW,
): Task[] {
  return tasks.filter((task) => {
    if (!canViewTask(task, user, patients)) return false;
    if (!matchesSlice(task, slice, user, nowIso)) return false;
    if (!matchesTaskSearch(task, filters.query, user, patients)) return false;
    if (filters.stage && task.stage !== filters.stage) return false;
    if (filters.status && task.status !== filters.status) return false;
    if (filters.priority && task.priority !== filters.priority) return false;
    if (filters.origin && task.origin !== filters.origin) return false;

    if (filters.assigneeId) {
      if (filters.assigneeId === "__queue__") {
        if (task.assigneeId !== null) return false;
      } else if (task.assigneeId !== filters.assigneeId) {
        return false;
      }
    }

    const patient = findPatient(patients, task.patientRefId);
    const masked = maskPatientForRole(patient, user.role, task.kind);
    if (filters.clinic && user.role !== "smm") {
      const clinic = masked?.clinic ?? task.clinicOverride ?? "";
      if (clinic !== filters.clinic) return false;
    }
    if (filters.directionId) {
      if ((masked?.directionId ?? "") !== filters.directionId) return false;
    }
    return true;
  });
}

export function countSlices(
  tasks: Task[],
  user: TeamMember,
  patients: PatientSummary[],
  nowIso = DEMO_NOW,
): Record<TaskSliceId, number> {
  const visible = tasks.filter((task) => canViewTask(task, user, patients));
  const counts = {} as Record<TaskSliceId, number>;
  for (const slice of getRoleSlices(user.role)) {
    counts[slice.id] = visible.filter((task) =>
      matchesSlice(task, slice.id, user, nowIso),
    ).length;
  }
  return counts;
}

export function groupTasks(
  tasks: Task[],
  grouping: TaskGrouping,
  user: TeamMember,
  patients: PatientSummary[],
  nowIso = DEMO_NOW,
  sort: TaskSort = defaultTaskSort,
): TaskGroup[] {
  if (grouping === "due") {
    const map = new Map<DueBucket, Task[]>();
    for (const bucket of dueBucketOrder) map.set(bucket, []);
    for (const task of tasks) {
      const bucket = getDueBucket(task, nowIso);
      map.get(bucket)!.push(task);
    }
    return dueBucketOrder
      .map((bucket): TaskGroup => ({
        id: bucket,
        label: dueBucketLabels[bucket],
        tone:
          bucket === "overdue"
            ? "danger"
            : bucket === "today"
              ? "warning"
              : "neutral",
        tasks: sortTasks(map.get(bucket)!, sort, user, patients),
      }))
      .filter((group) => group.tasks.length > 0);
  }

  if (grouping === "stage") {
    const map = new Map<string, Task[]>();
    for (const stage of stageOrder) map.set(stage, []);
    for (const task of tasks) {
      map.get(task.stage)!.push(task);
    }
    return stageOrder
      .map((stage): TaskGroup => ({
        id: stage,
        label: stageLabels[stage],
        tone: "neutral",
        tasks: sortTasks(map.get(stage)!, sort, user, patients),
      }))
      .filter((group) => group.tasks.length > 0);
  }

  const map = new Map<string, { label: string; tasks: Task[] }>();
  for (const task of tasks) {
    const patient = findPatient(patients, task.patientRefId);
    const masked = maskPatientForRole(patient, user.role, task.kind);
    const key = masked
      ? user.role === "smm"
        ? `op:${masked.operationShortName}:${masked.displayName}`
        : `patient:${masked.id}`
      : "no-patient";
    const label = masked
      ? user.role === "smm"
        ? `${masked.operationShortName} · ${masked.displayName}`
        : masked.patientId
          ? `${masked.displayName} · ${masked.patientId}`
          : masked.displayName
      : "Без привязки к пациенту";
    const existing = map.get(key);
    if (existing) existing.tasks.push(task);
    else map.set(key, { label, tasks: [task] });
  }
  return [...map.entries()]
    .map(([id, value]): TaskGroup => ({
      id,
      label: value.label,
      tone: "neutral",
      tasks: sortTasks(value.tasks, sort, user, patients),
    }))
    .sort((a, b) => {
      if (a.id === "no-patient") return 1;
      if (b.id === "no-patient") return -1;
      return a.label.localeCompare(b.label, "ru-RU");
    });
}
