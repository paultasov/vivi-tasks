import { getMemberById } from "./catalog";
import { canCancelTask, canReopenTask, canRescheduleTask } from "./permissions";
import {
  DEMO_NOW,
  type AppNotification,
  type CreateTaskInput,
  type PatientSummary,
  type Task,
  type TaskHistoryEntry,
  type TaskStatus,
  type TeamMember,
  type UserRole,
} from "./model";

export interface WorkflowResult {
  ok: true;
  tasks: Task[];
  createdTaskId?: string;
  notice?: string;
  notifications?: AppNotification[];
}

export interface WorkflowError {
  ok: false;
  error: string;
}

export type WorkflowOutcome = WorkflowResult | WorkflowError;

let idCounter = 1;
const nextId = (prefix: string) => `${prefix}-${Date.now()}-${idCounter++}`;

function entry(
  actor: TeamMember | { id: string; name: string },
  type: TaskHistoryEntry["type"],
  summary: string,
  nowIso: string,
  reason?: string,
  privateToSurgeon?: boolean,
): TaskHistoryEntry {
  return {
    id: nextId("h"),
    at: nowIso,
    actorId: actor.id,
    actorName: actor.name,
    type,
    summary,
    ...(reason ? { reason } : {}),
    ...(privateToSurgeon ? { privateToSurgeon: true } : {}),
  };
}

function makeNotification(
  recipient: { role?: UserRole; id?: string | null },
  title: string,
  detail: string,
  taskId: string | undefined,
  nowIso: string,
): AppNotification {
  return {
    id: nextId("ntf"),
    at: nowIso,
    recipientRole: recipient.role,
    recipientId: recipient.id,
    title,
    detail,
    taskId,
    read: false,
  };
}

function addHours(iso: string, hours: number): string {
  const date = new Date(Date.parse(iso) + hours * 3_600_000);
  return toMoscowIso(date);
}

function tomorrowAt10(nowIso: string): string {
  const day = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Europe/Moscow",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(Date.parse(nowIso) + 86_400_000));
  return `${day}T10:00:00+03:00`;
}

export function toMoscowIso(date: Date): string {
  const parts = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Europe/Moscow",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  })
    .formatToParts(date)
    .reduce<Record<string, string>>((acc, part) => {
      if (part.type !== "literal") acc[part.type] = part.value;
      return acc;
    }, {});
  return `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}:${parts.second}+03:00`;
}

function updateTask(
  tasks: Task[],
  taskId: string,
  updater: (task: Task) => Task,
): Task[] {
  return tasks.map((task) => (task.id === taskId ? updater(task) : task));
}

export function takeFromQueue(
  tasks: Task[],
  taskId: string,
  actor: TeamMember,
  nowIso = DEMO_NOW,
): WorkflowOutcome {
  const target = tasks.find((task) => task.id === taskId);
  if (!target) return { ok: false, error: "Задача не найдена" };
  if (target.assigneeId !== null) {
    return { ok: false, error: "Задача уже назначена исполнителю" };
  }
  const next = updateTask(tasks, taskId, (task) => ({
    ...task,
    assigneeId: actor.id,
    status: task.status === "todo" ? "in_progress" : task.status,
    history: [
      ...task.history,
      entry(
        actor,
        "assigned",
        `Взято в работу из общей очереди (${actor.name})`,
        nowIso,
      ),
    ],
  }));
  return {
    ok: true,
    tasks: next,
    notice: "Задача взята в работу",
  };
}

export function reassignTask(
  tasks: Task[],
  taskId: string,
  newAssigneeId: string | null,
  actor: TeamMember,
  nowIso = DEMO_NOW,
): WorkflowOutcome {
  const target = tasks.find((task) => task.id === taskId);
  if (!target) return { ok: false, error: "Задача не найдена" };
  if (target.assigneeId === newAssigneeId) {
    return { ok: true, tasks };
  }
  const prevName = getMemberById(target.assigneeId)?.name ?? "Общая очередь";
  const nextName = getMemberById(newAssigneeId)?.name ?? "Общая очередь";
  const nextMember = getMemberById(newAssigneeId);
  const returningToQueue = newAssigneeId === null;
  const next = updateTask(tasks, taskId, (task) => ({
    ...task,
    assigneeId: newAssigneeId,
    targetRole: nextMember ? nextMember.role : task.targetRole,
    status:
      returningToQueue && task.status === "in_progress" ? "todo" : task.status,
    history: [
      ...task.history,
      entry(
        actor,
        "assigned",
        returningToQueue
          ? `Возвращено в общую очередь (${prevName} → Общая очередь)`
          : `${prevName} → ${nextName}`,
        nowIso,
      ),
    ],
  }));
  const notifications: AppNotification[] = [];
  if (newAssigneeId && newAssigneeId !== actor.id) {
    notifications.push(
      makeNotification(
        { id: newAssigneeId, role: nextMember?.role },
        "Вам назначена задача",
        `${actor.name} назначил(а) задачу «${target.title}»`,
        target.id,
        nowIso,
      ),
    );
  }
  return {
    ok: true,
    tasks: next,
    notice: returningToQueue
      ? "Задача возвращена в общую очередь (срез «Общая очередь»)"
      : `Исполнитель изменён: ${nextName} — уведомление отправлено`,
    notifications,
  };
}

export function setWaitingWithReason(
  tasks: Task[],
  taskId: string,
  reason: string,
  actor: TeamMember,
  nowIso = DEMO_NOW,
): WorkflowOutcome {
  const target = tasks.find((task) => task.id === taskId);
  if (!target) return { ok: false, error: "Задача не найдена" };
  if (target.assigneeId === null) {
    return {
      ok: false,
      error: "Сначала возьмите задачу в работу или назначьте исполнителя",
    };
  }
  const trimmed = reason.trim();
  if (!trimmed) {
    return { ok: false, error: "Укажите причину ожидания" };
  }
  const next = updateTask(tasks, taskId, (task) => ({
    ...task,
    status: "waiting",
    history: [
      ...task.history,
      entry(
        actor,
        "status_changed",
        "Переведена в статус «Ждёт ответа»",
        nowIso,
        trimmed,
      ),
    ],
  }));
  return {
    ok: true,
    tasks: next,
    notice: "Задача переведена в «Ждёт ответа» — причина записана в историю",
  };
}

export function reopenTaskWithReason(
  tasks: Task[],
  taskId: string,
  nextStatus: Exclude<TaskStatus, "done" | "cancelled">,
  reason: string,
  newAssigneeId: string | null | undefined,
  actor: TeamMember,
  nowIso = DEMO_NOW,
): WorkflowOutcome {
  const target = tasks.find((task) => task.id === taskId);
  if (!target) return { ok: false, error: "Задача не найдена" };
  if (!canReopenTask(target, actor)) {
    return {
      ok: false,
      error: "Вернуть автоматическую задачу в работу может только хирург",
    };
  }
  const trimmed = reason.trim();
  if (!trimmed) {
    return { ok: false, error: "Укажите, что именно нужно доработать" };
  }
  const effectiveAssigneeId =
    newAssigneeId !== undefined ? newAssigneeId : target.assigneeId;
  const effectiveMember = getMemberById(effectiveAssigneeId);
  const previousMember = getMemberById(target.assigneeId);
  const statusText: Record<Exclude<TaskStatus, "done" | "cancelled">, string> = {
    todo: "К выполнению",
    in_progress: "В работе",
    waiting: "Ждёт ответа",
  };
  const assigneeChanged = effectiveAssigneeId !== target.assigneeId;
  const summaryParts = [
    `Возвращена в работу (${statusText[nextStatus]})`,
    assigneeChanged
      ? `исполнитель: ${previousMember?.name ?? "Общая очередь"} → ${effectiveMember?.name ?? "Общая очередь"}`
      : null,
  ].filter(Boolean);

  const next = updateTask(tasks, taskId, (task) => ({
    ...task,
    status: nextStatus,
    archived: false,
    archivedAt: undefined,
    assigneeId: effectiveAssigneeId,
    targetRole: effectiveMember ? effectiveMember.role : task.targetRole,
    payload: {
      ...task.payload,
      reopenReason: trimmed,
      nextStepSummary: undefined,
    },
    history: [
      ...task.history,
      entry(actor, "status_changed", summaryParts.join(" · "), nowIso, trimmed),
    ],
  }));

  const notifications: AppNotification[] = [];
  if (effectiveAssigneeId && effectiveAssigneeId !== actor.id) {
    notifications.push(
      makeNotification(
        { id: effectiveAssigneeId, role: effectiveMember?.role },
        "Задача возвращена на доработку",
        `${actor.name} вернул(а) «${target.title}»: ${trimmed}`,
        target.id,
        nowIso,
      ),
    );
  }
  if (
    assigneeChanged &&
    target.assigneeId &&
    target.assigneeId !== actor.id &&
    target.assigneeId !== effectiveAssigneeId
  ) {
    notifications.push(
      makeNotification(
        { id: target.assigneeId, role: previousMember?.role },
        "Задача переназначена при возврате",
        `${actor.name} вернул(а) «${target.title}» и передал(а) ${effectiveMember?.name ?? "в общую очередь"}`,
        target.id,
        nowIso,
      ),
    );
  }

  return {
    ok: true,
    tasks: next,
    notice: effectiveMember
      ? `Задача возвращена в «${statusText[nextStatus]}» — уведомление отправлено ${effectiveMember.name}`
      : `Задача возвращена в «${statusText[nextStatus]}» (Общая очередь)`,
    notifications,
  };
}

export function archiveTask(
  tasks: Task[],
  taskId: string,
  actor: TeamMember,
  nowIso = DEMO_NOW,
): WorkflowOutcome {
  const target = tasks.find((task) => task.id === taskId);
  if (!target) return { ok: false, error: "Задача не найдена" };
  if (target.status !== "done" && target.status !== "cancelled") {
    return { ok: false, error: "В архив можно перенести только завершённую задачу" };
  }
  if (target.archived) return { ok: true, tasks };
  const next = updateTask(tasks, taskId, (task) => ({
    ...task,
    archived: true,
    archivedAt: nowIso,
    history: [
      ...task.history,
      entry(actor, "action", "Перенесена в архив", nowIso),
    ],
  }));
  return {
    ok: true,
    tasks: next,
    notice: "Задача перенесена в срез «Архив»",
  };
}

export function archiveCompletedTasks(
  tasks: Task[],
  taskIds: string[],
  actor: TeamMember,
  nowIso = DEMO_NOW,
): WorkflowOutcome {
  const idSet = new Set(taskIds);
  let count = 0;
  const next = tasks.map((task) => {
    if (
      !idSet.has(task.id) ||
      task.archived ||
      (task.status !== "done" && task.status !== "cancelled")
    ) {
      return task;
    }
    count += 1;
    return {
      ...task,
      archived: true,
      archivedAt: nowIso,
      history: [
        ...task.history,
        entry(actor, "action", "Перенесена в архив (массово)", nowIso),
      ],
    };
  });
  if (count === 0) {
    return { ok: false, error: "Нет выполненных задач для архивации" };
  }
  return {
    ok: true,
    tasks: next,
    notice: `В архив перенесено задач: ${count} (срез «Архив»)`,
  };
}

export function unarchiveTask(
  tasks: Task[],
  taskId: string,
  actor: TeamMember,
  nowIso = DEMO_NOW,
): WorkflowOutcome {
  const target = tasks.find((task) => task.id === taskId);
  if (!target) return { ok: false, error: "Задача не найдена" };
  if (!target.archived) return { ok: true, tasks };
  const next = updateTask(tasks, taskId, (task) => ({
    ...task,
    archived: false,
    archivedAt: undefined,
    history: [
      ...task.history,
      entry(actor, "action", "Возвращена из архива в «Выполнено»", nowIso),
    ],
  }));
  return {
    ok: true,
    tasks: next,
    notice: "Задача возвращена из архива в срез «Выполнено»",
  };
}

export function updatePatientNote(
  patients: PatientSummary[],
  tasks: Task[],
  patientId: string,
  taskId: string,
  field: "medicalSummary" | "surgeonPrivateNote",
  value: string,
  actor: TeamMember,
  nowIso = DEMO_NOW,
): {
  ok: true;
  patients: PatientSummary[];
  tasks: Task[];
  notice: string;
} | WorkflowError {
  if (actor.role !== "surgeon") {
    return { ok: false, error: "Редактировать это поле может только хирург" };
  }
  const trimmed = value.trim();
  const targetPatient = patients.find((p) => p.id === patientId);
  if (!targetPatient) {
    return { ok: false, error: "Карточка пациента не найдена" };
  }
  const nextPatients = patients.map((p) =>
    p.id === patientId ? { ...p, [field]: trimmed || undefined } : p,
  );
  const label =
    field === "medicalSummary"
      ? "Обновлена медицинская сводка пациента"
      : "Обновлена приватная заметка хирурга";
  const nextTasks = updateTask(tasks, taskId, (task) => ({
    ...task,
    history: [
      ...task.history,
      entry(
        actor,
        "action",
        label,
        nowIso,
        trimmed || "Очищено",
        field === "surgeonPrivateNote",
      ),
    ],
  }));
  return {
    ok: true,
    patients: nextPatients,
    tasks: nextTasks,
    notice: `${label} — изменение записано в историю`,
  };
}

export function changeTaskStatus(
  tasks: Task[],
  taskId: string,
  nextStatus: TaskStatus,
  actor: TeamMember,
  nowIso = DEMO_NOW,
): WorkflowOutcome {
  const target = tasks.find((task) => task.id === taskId);
  if (!target) return { ok: false, error: "Задача не найдена" };
  if (nextStatus === "cancelled") {
    return { ok: false, error: "Для отмены задачи укажите причину" };
  }
  if (target.assigneeId === null) {
    return {
      ok: false,
      error: "Сначала возьмите задачу в работу или назначьте исполнителя",
    };
  }
  if (target.status === "done" && !canReopenTask(target, actor)) {
    return {
      ok: false,
      error: "Переоткрыть автоматическую задачу может только хирург",
    };
  }
  if (target.status === nextStatus) return { ok: true, tasks };

  const statusText: Record<TaskStatus, string> = {
    todo: "К выполнению",
    in_progress: "В работе",
    waiting: "Ждёт ответа",
    done: "Выполнена",
    cancelled: "Отменена",
  };

  const next = updateTask(tasks, taskId, (task) => ({
    ...task,
    status: nextStatus,
    history: [
      ...task.history,
      entry(
        actor,
        "status_changed",
        `Статус: ${statusText[task.status]} → ${statusText[nextStatus]}`,
        nowIso,
      ),
    ],
  }));
  return { ok: true, tasks: next };
}

export function completeTaskWithResult(
  tasks: Task[],
  taskId: string,
  result: string,
  actor: TeamMember,
  nowIso = DEMO_NOW,
): WorkflowOutcome {
  const target = tasks.find((task) => task.id === taskId);
  if (!target) return { ok: false, error: "Задача не найдена" };
  const trimmed = result.trim();
  if (!trimmed) {
    return { ok: false, error: "Кратко укажите результат выполнения" };
  }
  const next = updateTask(tasks, taskId, (task) => ({
    ...task,
    status: "done",
    assigneeId: task.assigneeId ?? actor.id,
    history: [
      ...task.history,
      entry(actor, "action", "Задача выполнена", nowIso, trimmed),
    ],
  }));
  return {
    ok: true,
    tasks: next,
    notice: "Задача выполнена, результат записан в историю",
  };
}

export function rescheduleTask(
  tasks: Task[],
  taskId: string,
  newDueAt: string,
  reason: string,
  actor: TeamMember,
  nowIso = DEMO_NOW,
): WorkflowOutcome {
  const target = tasks.find((task) => task.id === taskId);
  if (!target) return { ok: false, error: "Задача не найдена" };
  if (!canRescheduleTask(target, actor)) {
    return { ok: false, error: "Нет прав на перенос срока этой задачи" };
  }
  const trimmed = reason.trim();
  if (!trimmed) {
    return { ok: false, error: "Укажите причину переноса срока" };
  }
  if (!newDueAt || !Number.isFinite(Date.parse(newDueAt))) {
    return { ok: false, error: "Укажите корректную дату и время" };
  }

  const fmt = (iso: string | null) =>
    iso
      ? new Intl.DateTimeFormat("ru-RU", {
          day: "2-digit",
          month: "2-digit",
          hour: "2-digit",
          minute: "2-digit",
          timeZone: "Europe/Moscow",
        }).format(new Date(iso))
      : "Без срока";

  const next = updateTask(tasks, taskId, (task) => ({
    ...task,
    dueAt: newDueAt,
    rescheduleCount: task.rescheduleCount + 1,
    history: [
      ...task.history,
      entry(
        actor,
        "rescheduled",
        `Срок перенесён: ${fmt(task.dueAt)} → ${fmt(newDueAt)}`,
        nowIso,
        trimmed,
      ),
    ],
  }));
  return {
    ok: true,
    tasks: next,
    notice: `Срок задачи перенесён на ${fmt(newDueAt)}`,
  };
}

export function cancelTask(
  tasks: Task[],
  taskId: string,
  reason: string,
  actor: TeamMember,
  nowIso = DEMO_NOW,
): WorkflowOutcome {
  const target = tasks.find((task) => task.id === taskId);
  if (!target) return { ok: false, error: "Задача не найдена" };
  if (!canCancelTask(target, actor)) {
    return {
      ok: false,
      error: "Критическую клиническую задачу может отменить только хирург",
    };
  }
  const trimmed = reason.trim();
  if (!trimmed) {
    return { ok: false, error: "Укажите причину отмены задачи" };
  }
  const next = updateTask(tasks, taskId, (task) => ({
    ...task,
    status: "cancelled",
    history: [
      ...task.history,
      entry(actor, "cancelled", "Задача отменена", nowIso, trimmed),
    ],
  }));
  return {
    ok: true,
    tasks: next,
    notice: "Задача отменена",
  };
}

export function addTaskComment(
  tasks: Task[],
  taskId: string,
  text: string,
  actor: TeamMember,
  nowIso = DEMO_NOW,
): WorkflowOutcome {
  const trimmed = text.trim();
  if (!trimmed) return { ok: false, error: "Введите текст комментария" };
  const target = tasks.find((task) => task.id === taskId);
  if (!target) return { ok: false, error: "Задача не найдена" };
  const next = updateTask(tasks, taskId, (task) => ({
    ...task,
    history: [...task.history, entry(actor, "comment", trimmed, nowIso)],
  }));
  return { ok: true, tasks: next };
}

export function createManualTask(
  tasks: Task[],
  input: CreateTaskInput,
  actor: TeamMember,
  nowIso = DEMO_NOW,
): WorkflowOutcome {
  const title = input.title.trim();
  if (!title) return { ok: false, error: "Укажите название задачи" };
  const id = nextId("task-manual");
  const created: Task = {
    id,
    kind: "MANUAL",
    origin: "manual",
    stage: input.stage,
    title,
    description: input.description.trim(),
    status: "todo",
    priority: input.priority,
    targetRole: input.targetRole,
    assigneeId: input.assigneeId,
    createdById: actor.id,
    createdAt: nowIso,
    dueAt: input.dueAt,
    rescheduleCount: 0,
    patientRefId: input.patientRefId,
    clinicOverride: input.clinicOverride,
    history: [
      entry(
        actor,
        "created",
        input.assigneeId
          ? `Создана ручная задача (исполнитель: ${getMemberById(input.assigneeId)?.name ?? "—"})`
          : "Создана ручная задача в общую очередь",
        nowIso,
      ),
    ],
  };
  return {
    ok: true,
    tasks: [created, ...tasks],
    createdTaskId: id,
    notice: "Задача создана",
  };
}

export function handleLeadCallOutcome(
  tasks: Task[],
  taskId: string,
  outcome: "connected" | "no_answer" | "callback" | "refused",
  options: { comment?: string; callbackAt?: string },
  actor: TeamMember,
  nowIso = DEMO_NOW,
): WorkflowOutcome {
  const target = tasks.find((task) => task.id === taskId);
  if (!target) return { ok: false, error: "Задача не найдена" };
  const currentAttempt = Number(target.payload?.attempt ?? 1);

  if (outcome === "connected") {
    const next = updateTask(tasks, taskId, (task) => ({
      ...task,
      status: "done",
      assigneeId: task.assigneeId ?? actor.id,
      payload: { ...task.payload, result: "Дозвонились · перевод в запись" },
      history: [
        ...task.history,
        entry(
          actor,
          "action",
          "Дозвонились до лида — перевод в запись на консультацию",
          nowIso,
          options.comment?.trim() || undefined,
        ),
      ],
    }));
    return { ok: true, tasks: next, notice: "Лид переведён в запись" };
  }

  if (outcome === "refused") {
    const reason = options.comment?.trim();
    if (!reason) return { ok: false, error: "Укажите причину отказа" };
    const next = updateTask(tasks, taskId, (task) => ({
      ...task,
      status: "done",
      assigneeId: task.assigneeId ?? actor.id,
      payload: { ...task.payload, result: "Отказ" },
      history: [
        ...task.history,
        entry(actor, "action", "Лид закрыт как отказ", nowIso, reason),
      ],
    }));
    return { ok: true, tasks: next, notice: "Лид закрыт как отказ" };
  }

  if (outcome === "callback") {
    const reason = options.comment?.trim();
    if (!reason) return { ok: false, error: "Укажите комментарий к перезвону" };
    const nextDue = options.callbackAt || addHours(nowIso, 3);
    const next = updateTask(tasks, taskId, (task) => ({
      ...task,
      kind: "LEAD_CALLBACK",
      title: "Перезвонить лиду",
      status: "waiting",
      assigneeId: task.assigneeId ?? actor.id,
      dueAt: nextDue,
      rescheduleCount: task.rescheduleCount + 1,
      history: [
        ...task.history,
        entry(actor, "rescheduled", "Запланирован повторный звонок", nowIso, reason),
      ],
    }));
    return {
      ok: true,
      tasks: next,
      notice:
        "Перезвон запланирован — задача перемещена в «Ждут ответа» и обновлённый срок",
    };
  }

  if (currentAttempt >= 3) {
    const next = updateTask(tasks, taskId, (task) => ({
      ...task,
      status: "done",
      assigneeId: task.assigneeId ?? actor.id,
      payload: {
        ...task.payload,
        attempt: 3,
        result: "Нет связи",
        nextStepSummary:
          "Лид переведён в статус «Нет связи», задача перемещена в срез «Выполнено».",
      },
      history: [
        ...task.history,
        entry(
          actor,
          "auto_closed",
          "Попытка 3/3: не ответил. Статус лида «Нет связи», задача закрыта",
          nowIso,
        ),
      ],
    }));
    return {
      ok: true,
      tasks: next,
      notice:
        "После 3-й попытки задача закрыта со статусом «Нет связи» (срез «Выполнено»)",
    };
  }

  const nextAttempt = currentAttempt + 1;
  const nextDue = nextAttempt === 2 ? addHours(nowIso, 3) : tomorrowAt10(nowIso);
  const dueHint = nextAttempt === 2 ? "через 3 часа (группа «Сегодня»)" : "завтра в 10:00 (группа «Завтра»)";
  const next = updateTask(tasks, taskId, (task) => ({
    ...task,
    kind: "LEAD_RETRY",
    title: `Повторная попытка связи с лидом (${nextAttempt}/3)`,
    status: "todo",
    assigneeId: task.assigneeId ?? actor.id,
    dueAt: nextDue,
    payload: { ...task.payload, attempt: nextAttempt, maxAttempts: 3 },
    history: [
      ...task.history,
      entry(
        actor,
        "action",
        `Попытка ${currentAttempt}/3: не ответил → запланирована попытка ${nextAttempt}/3 (${dueHint})`,
        nowIso,
      ),
    ],
  }));
  return {
    ok: true,
    tasks: next,
    notice: `Попытка ${nextAttempt}/3 запланирована на ${dueHint} — остаётся в «Моих задачах»`,
  };
}

export function handleDischargePick(
  tasks: Task[],
  taskId: string,
  choice: "surgeon" | "assistant" | "self",
  assistantId: string | null,
  actor: TeamMember,
  nowIso = DEMO_NOW,
): WorkflowOutcome {
  const target = tasks.find((task) => task.id === taskId);
  if (!target) return { ok: false, error: "Задача не найдена" };
  if (choice === "assistant" && !assistantId) {
    return { ok: false, error: "Выберите ассистента для выписки" };
  }

  const assistant = getMemberById(assistantId);
  const choiceLabel =
    choice === "surgeon"
      ? "Выписываю сам"
      : choice === "assistant"
        ? `Ассистент (${assistant?.name ?? "—"})`
        : "Выписывается самостоятельно";

  let next = updateTask(tasks, taskId, (task) => ({
    ...task,
    status: "done",
    payload: { ...task.payload, selectedResponsible: choiceLabel },
    history: [
      ...task.history,
      entry(actor, "action", `Выбран ответственный за выписку: ${choiceLabel}`, nowIso),
    ],
  }));

  if (target.linkedTaskId) {
    next = updateTask(next, target.linkedTaskId, (linked) =>
      linked.status === "done" || linked.status === "cancelled"
        ? linked
        : {
            ...linked,
            status: "done",
            history: [
              ...linked.history,
              entry(
                { id: "system", name: "Система" },
                "auto_closed",
                `Автозакрыто: хирург указал ответственного (${choiceLabel})`,
                nowIso,
              ),
            ],
          },
    );
  }

  const dischargeDate =
    typeof target.payload?.dischargeDueAt === "string"
      ? target.payload.dischargeDueAt
      : tomorrowAt10(nowIso);

  const createdId = nextId("task-discharge");
  const followUp: Task =
    choice === "self"
      ? {
          id: createdId,
          kind: "DISCHARGE_SELF_CHECK",
          origin: "auto",
          stage: "op_discharge",
          title: "Проверить документы при самостоятельной выписке",
          description:
            "Убедиться, что пациент получил рекомендации, документы и дату первого осмотра.",
          status: "todo",
          priority: "normal",
          targetRole: "manager",
          assigneeId: "u-mgr-1",
          createdById: "system",
          createdAt: nowIso,
          dueAt: dischargeDate,
          rescheduleCount: 0,
          linkedTaskId: target.id,
          patientRefId: target.patientRefId,
          history: [
            entry(
              { id: "system", name: "Система" },
              "created",
              "Создано после выбора самостоятельной выписки",
              nowIso,
            ),
          ],
        }
      : {
          id: createdId,
          kind: "DISCHARGE_DO",
          origin: "auto",
          stage: "op_discharge",
          title: "Провести выписку пациента",
          description:
            "Оформить 5 документов выписки (протокол, осмотр, акт, эпикриз, рекомендации) и завершить выписку.",
          status: "todo",
          priority: "high",
          targetRole: choice === "surgeon" ? "surgeon" : "assistant",
          assigneeId: choice === "surgeon" ? actor.id : assistantId,
          createdById: "system",
          createdAt: nowIso,
          dueAt: dischargeDate,
          rescheduleCount: 0,
          linkedTaskId: target.id,
          patientRefId: target.patientRefId,
          payload: {
            checklist: [
              { id: "proto", label: "Протокол операции", done: true },
              { id: "exam", label: "Осмотр при выписке", done: false },
              { id: "act", label: "Акт выполненных услуг", done: false },
              { id: "epicrisis", label: "Выписной эпикриз", done: false },
              { id: "recs", label: "Рекомендации пациенту", done: false },
            ],
          },
          history: [
            entry(
              { id: "system", name: "Система" },
              "created",
              `Назначена очная выписка (${choiceLabel})`,
              nowIso,
            ),
          ],
        };

  const nextStepSummary =
    choice === "self"
      ? "Создана задача менеджеру Марии Соколовой на проверку документов, эскалация закрыта."
      : choice === "surgeon"
        ? "Создана задача на очную выписку у хирурга, эскалация менеджера закрыта."
        : `Создана задача на выписку у ассистента ${assistant?.name ?? "—"}, эскалация менеджера закрыта.`;

  next = updateTask(next, taskId, (task) => ({
    ...task,
    payload: { ...task.payload, nextStepSummary },
  }));

  const notifications: AppNotification[] = [
    makeNotification(
      choice === "self"
        ? { id: "u-mgr-1", role: "manager" }
        : choice === "assistant"
          ? { id: assistantId, role: "assistant" }
          : { id: "u-mgr-1", role: "manager" },
      "Назначен ответственный за выписку",
      `${actor.name}: ${choiceLabel}. ${nextStepSummary}`,
      createdId,
      nowIso,
    ),
  ];

  return {
    ok: true,
    tasks: [followUp, ...next],
    createdTaskId: createdId,
    notice: `Ответственный выбран (${choiceLabel}) → ${nextStepSummary}`,
    notifications,
  };
}

export function handleAssignAssistant(
  tasks: Task[],
  taskId: string,
  assistantId: string,
  actor: TeamMember,
  nowIso = DEMO_NOW,
): WorkflowOutcome {
  const target = tasks.find((task) => task.id === taskId);
  const assistant = getMemberById(assistantId);
  if (!target || !assistant) {
    return { ok: false, error: "Выберите ассистента из списка" };
  }

  const next = updateTask(tasks, taskId, (task) => ({
    ...task,
    status: "done",
    assigneeId: task.assigneeId ?? actor.id,
    payload: { ...task.payload, assignedAssistantId: assistant.id },
    history: [
      ...task.history,
      entry(
        actor,
        "action",
        `Назначен ассистент на операцию: ${assistant.name}`,
        nowIso,
      ),
    ],
  }));

  const createdId = nextId("task-ast-confirm");
  const confirmTask: Task = {
    id: createdId,
    kind: "OP_CONFIRM_ASSISTANT",
    origin: "auto",
    stage: "op_prep",
    title: "Подтвердить участие в операции",
    description:
      "Менеджер назначил вас ассистентом на операцию. Подтвердите участие или отклоните с указанием причины.",
    status: "todo",
    priority: "high",
    targetRole: "assistant",
    assigneeId: assistant.id,
    createdById: "system",
    createdAt: nowIso,
    dueAt: addHours(nowIso, 24),
    rescheduleCount: 0,
    linkedTaskId: target.id,
    patientRefId: target.patientRefId,
    history: [
      entry(
        { id: "system", name: "Система" },
        "created",
        `Создано после назначения ассистента (${actor.name})`,
        nowIso,
      ),
    ],
  };

  const nextWithSummary = updateTask(next, taskId, (task) => ({
    ...task,
    payload: {
      ...task.payload,
      nextStepSummary: `Создана задача подтверждения участия у ассистента ${assistant.name} (уведомление отправлено).`,
    },
  }));

  return {
    ok: true,
    tasks: [confirmTask, ...nextWithSummary],
    createdTaskId: createdId,
    notice: `Ассистент ${assistant.name} назначен → отправлена задача на подтверждение участия`,
    notifications: [
      makeNotification(
        { id: assistant.id, role: "assistant" },
        "Назначение ассистентом на операцию",
        `${actor.name} назначил(а) вас ассистентом. Подтвердите участие в разделе «Задачи».`,
        createdId,
        nowIso,
      ),
    ],
  };
}

export function handleAssistantConfirm(
  tasks: Task[],
  taskId: string,
  decision: "confirm" | "decline",
  reason: string,
  actor: TeamMember,
  nowIso = DEMO_NOW,
): WorkflowOutcome {
  const target = tasks.find((task) => task.id === taskId);
  if (!target) return { ok: false, error: "Задача не найдена" };

  if (decision === "confirm") {
    const next = updateTask(tasks, taskId, (task) => ({
      ...task,
      status: "done",
      history: [
        ...task.history,
        entry(
          actor,
          "action",
          "Участие в операции подтверждено",
          nowIso,
          reason.trim() || undefined,
        ),
      ],
    }));
    return { ok: true, tasks: next, notice: "Участие в операции подтверждено" };
  }

  const trimmed = reason.trim();
  if (!trimmed) {
    return { ok: false, error: "Укажите причину отклонения участия" };
  }

  let next = updateTask(tasks, taskId, (task) => ({
    ...task,
    status: "cancelled",
    history: [
      ...task.history,
      entry(actor, "cancelled", "Ассистент отклонил участие в операции", nowIso, trimmed),
    ],
  }));

  if (target.linkedTaskId && next.some((t) => t.id === target.linkedTaskId)) {
    next = updateTask(next, target.linkedTaskId, (linked) => ({
      ...linked,
      status: "todo",
      priority: "high",
      isEscalation: true,
      payload: { ...linked.payload, declinedBy: actor.name, declineReason: trimmed },
      history: [
        ...linked.history,
        entry(
          actor,
          "action",
          `Задача переоткрыта: ${actor.name} отклонила участие`,
          nowIso,
          trimmed,
        ),
      ],
    }));
    return {
      ok: true,
      tasks: next,
      notice: "Участие отклонено — задача возвращена менеджеру",
    };
  }

  const createdId = nextId("task-reassign-ast");
  const managerTask: Task = {
    id: createdId,
    kind: "OP_ASSIGN_ASSISTANT",
    origin: "auto",
    stage: "op_prep",
    title: "Назначить другого ассистента на операцию",
    description: `${actor.name} отклонила участие: ${trimmed}`,
    status: "todo",
    priority: "high",
    targetRole: "manager",
    assigneeId: "u-mgr-1",
    createdById: "system",
    createdAt: nowIso,
    dueAt: addHours(nowIso, 6),
    rescheduleCount: 0,
    isEscalation: true,
    linkedTaskId: target.id,
    patientRefId: target.patientRefId,
    payload: { declinedBy: actor.name, declineReason: trimmed },
    history: [
      entry(
        actor,
        "created",
        `Эскалация: ${actor.name} отклонила участие в операции`,
        nowIso,
        trimmed,
      ),
    ],
  };

  return {
    ok: true,
    tasks: [managerTask, ...next],
    createdTaskId: createdId,
    notice: "Участие отклонено — создана срочная задача менеджеру",
  };
}

export function handleProtocolSubmit(
  tasks: Task[],
  taskId: string,
  permissionLevel: 1 | 2 | 3,
  summaryText: string,
  actor: TeamMember,
  nowIso = DEMO_NOW,
): WorkflowOutcome {
  const target = tasks.find((task) => task.id === taskId);
  if (!target) return { ok: false, error: "Задача не найдена" };

  if (permissionLevel === 3) {
    const next = updateTask(tasks, taskId, (task) => ({
      ...task,
      status: "done",
      payload: {
        ...task.payload,
        protocolStatus: "Утверждён",
        protocolSummary: summaryText.trim() || task.payload?.protocolSummary,
      },
      history: [
        ...task.history,
        entry(
          actor,
          "action",
          "Протокол заполнен и утверждён по праву «Карт-бланш»",
          nowIso,
        ),
      ],
    }));
    return { ok: true, tasks: next, notice: "Протокол утверждён (Карт-бланш)" };
  }

  const createdId = nextId("task-proto-approve");
  const next = updateTask(tasks, taskId, (task) => ({
    ...task,
    status: "waiting",
    linkedTaskId: createdId,
    payload: {
      ...task.payload,
      protocolStatus: "На проверке",
      protocolSummary: summaryText.trim() || task.payload?.protocolSummary,
    },
    history: [
      ...task.history,
      entry(actor, "action", "Протокол отправлен на проверку хирургу", nowIso),
    ],
  }));

  const approveTask: Task = {
    id: createdId,
    kind: "PROTOCOL_APPROVE",
    origin: "auto",
    stage: "op_discharge",
    title:
      target.kind === "EXAM_PROTOCOL_FILL"
        ? "Утвердить протокол осмотра"
        : "Утвердить протокол операции",
    description: `${actor.name} отправила протокол на проверку.`,
    status: "todo",
    priority: target.priority,
    targetRole: "surgeon",
    assigneeId: "u-surgeon",
    createdById: "system",
    createdAt: nowIso,
    dueAt: addHours(nowIso, 24),
    rescheduleCount: 0,
    linkedTaskId: target.id,
    patientRefId: target.patientRefId,
    payload: {
      submittedBy: actor.name,
      protocolSummary:
        summaryText.trim() ||
        (typeof target.payload?.protocolSummary === "string"
          ? target.payload.protocolSummary
          : "Протокол заполнен ассистентом и ожидает утверждения."),
    },
    history: [
      entry(
        actor,
        "created",
        "Протокол поступил на проверку хирургу",
        nowIso,
      ),
    ],
  };

  return {
    ok: true,
    tasks: [approveTask, ...next],
    createdTaskId: createdId,
    notice:
      "Протокол отправлен на проверку хирургу (Николай Григоряк · срез «Требуют решения»). Текущая задача переведена в «На проверке».",
    notifications: [
      makeNotification(
        { id: "u-surgeon", role: "surgeon" },
        "Протокол ожидает утверждения",
        `${actor.name} отправил(а) протокол на проверку.`,
        createdId,
        nowIso,
      ),
    ],
  };
}

export function handleProtocolDecision(
  tasks: Task[],
  taskId: string,
  decision: "approve" | "return",
  reason: string,
  actor: TeamMember,
  nowIso = DEMO_NOW,
): WorkflowOutcome {
  const target = tasks.find((task) => task.id === taskId);
  if (!target) return { ok: false, error: "Задача не найдена" };

  const linkedTask = target.linkedTaskId
    ? tasks.find((t) => t.id === target.linkedTaskId)
    : undefined;
  const assistantMember =
    getMemberById(linkedTask?.assigneeId ?? "u-ast-1") ??
    getMemberById("u-ast-1");
  const assistantName =
    typeof target.payload?.submittedBy === "string"
      ? target.payload.submittedBy
      : assistantMember?.name ?? "ассистенту";

  if (decision === "approve") {
    const note = reason.trim() || undefined;
    const nextStepSummary = `Протокол утверждён, PDF и рекомендации открыты пациенту. Уведомление отправлено ассистенту (${assistantName}).`;
    let next = updateTask(tasks, taskId, (task) => ({
      ...task,
      status: "done",
      payload: {
        ...task.payload,
        protocolStatus: "Утверждён",
        nextStepSummary,
      },
      history: [
        ...task.history,
        entry(
          actor,
          "action",
          "Протокол утверждён, PDF и рекомендации открыты",
          nowIso,
          note,
        ),
      ],
    }));
    if (target.linkedTaskId) {
      next = updateTask(next, target.linkedTaskId, (linked) => ({
        ...linked,
        status: "done",
        payload: { ...linked.payload, protocolStatus: "Утверждён" },
        history: [
          ...linked.history,
          entry(
            actor,
            "auto_closed",
            "Протокол утверждён хирургом — задача закрыта",
            nowIso,
            note,
          ),
        ],
      }));
    }
    return {
      ok: true,
      tasks: next,
      notice: `Протокол утверждён → открыт пациенту, ассистент (${assistantName}) уведомлён`,
      notifications: [
        makeNotification(
          { id: assistantMember?.id ?? "u-ast-1", role: "assistant" },
          "Протокол утверждён хирургом",
          `${actor.name} утвердил(а) протокол${note ? `: ${note}` : ""}.`,
          target.linkedTaskId ?? target.id,
          nowIso,
        ),
      ],
    };
  }

  const trimmed = reason.trim();
  if (!trimmed) {
    return { ok: false, error: "Укажите комментарий, что нужно доработать" };
  }

  const nextStepSummary = `Протокол возвращён на доработку ассистенту (${assistantName}) с приоритетом «Высокий». Уведомление отправлено.`;
  let next = updateTask(tasks, taskId, (task) => ({
    ...task,
    status: "done",
    payload: {
      ...task.payload,
      protocolStatus: "Возвращён",
      returnReason: trimmed,
      nextStepSummary,
    },
    history: [
      ...task.history,
      entry(
        actor,
        "action",
        `Протокол возвращён ассистенту (${assistantName}) на доработку`,
        nowIso,
        trimmed,
      ),
    ],
  }));

  if (target.linkedTaskId && next.some((t) => t.id === target.linkedTaskId)) {
    next = updateTask(next, target.linkedTaskId, (linked) => ({
      ...linked,
      status: "todo",
      priority: "high",
      payload: {
        ...linked.payload,
        protocolStatus: "Возвращён",
        returnReason: trimmed,
      },
      history: [
        ...linked.history,
        entry(
          actor,
          "action",
          "Хирург вернул протокол на доработку",
          nowIso,
          trimmed,
        ),
      ],
    }));
  }

  return {
    ok: true,
    tasks: next,
    notice: `Протокол возвращён на доработку → задача переоткрыта у ассистента (${assistantName})`,
    notifications: [
      makeNotification(
        { id: assistantMember?.id ?? "u-ast-1", role: "assistant" },
        "Протокол возвращён на доработку",
        `${actor.name} вернул(а) протокол: ${trimmed}`,
        target.linkedTaskId ?? target.id,
        nowIso,
      ),
    ],
  };
}

export function handleLabMedDecision(
  tasks: Task[],
  taskId: string,
  decision: "approved" | "acceptable" | "retest" | "question",
  comment: string,
  actor: TeamMember,
  nowIso = DEMO_NOW,
): WorkflowOutcome {
  const target = tasks.find((task) => task.id === taskId);
  if (!target) return { ok: false, error: "Задача не найдена" };

  if (decision === "retest") {
    const trimmed = comment.trim();
    if (!trimmed) {
      return { ok: false, error: "Укажите, какие анализы нужно досдать" };
    }
    const createdId = nextId("task-lab-retest");
    const next = updateTask(tasks, taskId, (task) => ({
      ...task,
      status: "waiting",
      linkedTaskId: createdId,
      payload: {
        ...task.payload,
        decision: "Требуется досдать",
        surgeonNote: trimmed,
        nextStepSummary:
          "Создана срочная задача менеджеру (Мария Соколова) на организацию досдачи анализов. Задача хирурга переведена в «Ждёт ответа».",
      },
      history: [
        ...task.history,
        entry(actor, "action", "Назначена досдача анализов → задача менеджеру", nowIso, trimmed),
      ],
    }));
    const managerTask: Task = {
      id: createdId,
      kind: "LAB_ORG_MISSING",
      origin: "auto",
      stage: "labs",
      title: "Запросить досдачу анализов по указанию хирурга",
      description: trimmed,
      status: "todo",
      priority: "high",
      targetRole: "manager",
      assigneeId: "u-mgr-1",
      createdById: "system",
      createdAt: nowIso,
      dueAt: addHours(nowIso, 6),
      rescheduleCount: 0,
      linkedTaskId: target.id,
      patientRefId: target.patientRefId,
      payload: {
        missingItems: [trimmed],
        requestedBySurgeon: actor.name,
      },
      history: [
        entry(
          actor,
          "created",
          "Создана задача на досдачу анализов по решению хирурга",
          nowIso,
          trimmed,
        ),
      ],
    };
    return {
      ok: true,
      tasks: [managerTask, ...next],
      createdTaskId: createdId,
      notice:
        "Создана задача менеджеру (Мария Соколова) на досдачу анализов; ваша задача переведена в «Ждёт ответа»",
      notifications: [
        makeNotification(
          { id: "u-mgr-1", role: "manager" },
          "Требуется досдача анализов",
          `${actor.name} назначил(а) досдачу: ${trimmed}`,
          createdId,
          nowIso,
        ),
      ],
    };
  }

  if (decision === "question") {
    const trimmed = comment.trim();
    if (!trimmed) {
      return {
        ok: false,
        error: "Укажите суть медицинского вопроса и инструкции для менеджера",
      };
    }
    const createdId = nextId("task-lab-question");
    const next = updateTask(tasks, taskId, (task) => ({
      ...task,
      status: "in_progress",
      priority: "critical",
      linkedTaskId: createdId,
      payload: {
        ...task.payload,
        decision: "Операция под вопросом",
        surgeonNote: trimmed,
        nextStepSummary:
          "Операция переведена в статус «Есть медицинский вопрос». Менеджеру (Мария Соколова) создана срочная задача связаться с пациентом и подготовить возможный перенос.",
      },
      history: [
        ...task.history,
        entry(
          actor,
          "action",
          "Операция переведена в статус «Под вопросом» → создана срочная задача менеджеру",
          nowIso,
          trimmed,
        ),
      ],
    }));
    const managerTask: Task = {
      id: createdId,
      kind: "OP_DOCS_PREOP",
      origin: "auto",
      stage: "op_prep",
      title: "Операция под вопросом: связаться с пациентом по решению хирурга",
      description: `Хирург отметил медицинский вопрос по анализам: ${trimmed}`,
      status: "todo",
      priority: "critical",
      targetRole: "manager",
      assigneeId: "u-mgr-1",
      createdById: "system",
      createdAt: nowIso,
      dueAt: addHours(nowIso, 2),
      rescheduleCount: 0,
      isEscalation: true,
      linkedTaskId: target.id,
      patientRefId: target.patientRefId,
      history: [
        entry(
          actor,
          "created",
          "Создана срочная задача менеджеру: операция под вопросом по анализам",
          nowIso,
          trimmed,
        ),
      ],
    };
    return {
      ok: true,
      tasks: [managerTask, ...next],
      createdTaskId: createdId,
      notice:
        "Операция отмечена «Под вопросом» → срочная задача и уведомление отправлены менеджеру (Мария Соколова)",
      notifications: [
        makeNotification(
          { id: "u-mgr-1", role: "manager" },
          "Операция под вопросом (анализы)",
          `${actor.name}: ${trimmed}`,
          createdId,
          nowIso,
        ),
      ],
    };
  }

  const label =
    decision === "approved"
      ? "Анализы проверены и одобрены"
      : "Отклонение признано допустимым, допуск выдан";
  const nextStepSummary =
    "Допуск к операции подтверждён в карточке пациента. Менеджер (Мария Соколова) получил уведомление о готовности анализов.";
  const next = updateTask(tasks, taskId, (task) => ({
    ...task,
    status: "done",
    payload: { ...task.payload, nextStepSummary },
    history: [
      ...task.history,
      entry(actor, "action", label, nowIso, comment.trim() || undefined),
    ],
  }));
  return {
    ok: true,
    tasks: next,
    notice: `${label} → уведомление о допуске отправлено менеджеру (Мария Соколова)`,
    notifications: [
      makeNotification(
        { id: "u-mgr-1", role: "manager" },
        "Допуск по анализам выдан",
        `${actor.name}: ${label}`,
        target.id,
        nowIso,
      ),
    ],
  };
}

export function handlePreferenceCardReturn(
  tasks: Task[],
  taskId: string,
  reason: string,
  actor: TeamMember,
  nowIso = DEMO_NOW,
): WorkflowOutcome {
  const target = tasks.find((task) => task.id === taskId);
  if (!target) return { ok: false, error: "Задача не найдена" };
  const trimmed = reason.trim();
  if (!trimmed) {
    return { ok: false, error: "Укажите, что нужно изменить в Preference Card" };
  }
  const createdId = nextId("task-sp-fix");
  const next = updateTask(tasks, taskId, (task) => ({
    ...task,
    status: "waiting",
    linkedTaskId: createdId,
    payload: {
      ...task.payload,
      nextStepSummary:
        "Отправлено на доработку менеджеру (Мария Соколова) и операционной сестре. Ваша задача переведена в «Ждёт ответа».",
    },
    history: [
      ...task.history,
      entry(
        actor,
        "action",
        "Surgeon’s Preference Card отправлена на доработку менеджеру (Мария Соколова)",
        nowIso,
        trimmed,
      ),
    ],
  }));

  const managerTask: Task = {
    id: createdId,
    kind: "OP_SUPPLIES",
    origin: "auto",
    stage: "op_prep",
    title: "Скорректировать Surgeon’s Preference Card по замечаниям хирурга",
    description: `Замечание хирурга: ${trimmed}. Обновите состав и подтвердите готовность операционной сестре.`,
    status: "todo",
    priority: "high",
    targetRole: "manager",
    assigneeId: "u-mgr-1",
    createdById: "system",
    createdAt: nowIso,
    dueAt: addHours(nowIso, 3),
    rescheduleCount: 0,
    isEscalation: true,
    linkedTaskId: target.id,
    patientRefId: target.patientRefId,
    history: [
      entry(
        actor,
        "created",
        "Создана задача менеджеру на доработку Surgeon’s Preference Card",
        nowIso,
        trimmed,
      ),
    ],
  };

  return {
    ok: true,
    tasks: [managerTask, ...next],
    createdTaskId: createdId,
    notice:
      "Preference Card отправлена на доработку → срочная задача создана менеджеру (Мария Соколова)",
    notifications: [
      makeNotification(
        { id: "u-mgr-1", role: "manager" },
        "Доработка Surgeon’s Preference Card",
        `${actor.name}: ${trimmed}`,
        createdId,
        nowIso,
      ),
    ],
  };
}

export function handleSmmAction(
  tasks: Task[],
  taskId: string,
  action: "plan_shoot" | "skip_shoot" | "upload_shoot" | "review_done",
  comment: string,
  actor: TeamMember,
  nowIso = DEMO_NOW,
): WorkflowOutcome {
  const target = tasks.find((task) => task.id === taskId);
  if (!target) return { ok: false, error: "Задача не найдена" };
  if (action === "skip_shoot" && !comment.trim()) {
    return { ok: false, error: "Укажите причину пропуска съёмки" };
  }
  const summaryMap = {
    plan_shoot: "Съёмка операции запланирована",
    skip_shoot: "Съёмка пропущена",
    upload_shoot: "Материалы съёмки загружены",
    review_done: "Материалы приняты в работу и скачаны",
  };
  const nextStepMap = {
    plan_shoot:
      "Уведомления о запланированной съёмке отправлены хирургу (Николай Григоряк) и менеджеру (Мария Соколова). Отметка появилась в карточке операции.",
    skip_shoot:
      "Хирург (Николай Григоряк) и менеджер (Мария Соколова) уведомлены о пропуске съёмки.",
    upload_shoot:
      "Материалы прикреплены к кейсу — уведомление отправлено хирургу (Николай Григоряк).",
    review_done:
      "Статус «Взято в работу» зафиксирован в истории задачи и виден хирургу.",
  };
  const next = updateTask(tasks, taskId, (task) => ({
    ...task,
    status: "done",
    payload: {
      ...task.payload,
      shootStatus: action === "plan_shoot" ? "Запланирована" : task.payload?.shootStatus,
      nextStepSummary: nextStepMap[action],
    },
    history: [
      ...task.history,
      entry(
        actor,
        "action",
        summaryMap[action],
        nowIso,
        comment.trim() || undefined,
      ),
    ],
  }));

  const notifications: AppNotification[] = [];
  if (action === "plan_shoot" || action === "skip_shoot") {
    notifications.push(
      makeNotification(
        { id: "u-surgeon", role: "surgeon" },
        action === "plan_shoot" ? "SMM запланировал съёмку операции" : "SMM пропустил съёмку",
        `${actor.name}: ${comment.trim() || summaryMap[action]}`,
        target.id,
        nowIso,
      ),
      makeNotification(
        { id: "u-mgr-1", role: "manager" },
        action === "plan_shoot" ? "SMM запланировал съёмку операции" : "SMM пропустил съёмку",
        `${actor.name}: ${comment.trim() || summaryMap[action]}`,
        target.id,
        nowIso,
      ),
    );
  } else if (action === "upload_shoot") {
    notifications.push(
      makeNotification(
        { id: "u-surgeon", role: "surgeon" },
        "Загружены материалы съёмки операции",
        `${actor.name}: ${comment.trim() || "Файлы доступны в галерее кейса"}`,
        target.id,
        nowIso,
      ),
    );
  }

  return {
    ok: true,
    tasks: next,
    notice: `${summaryMap[action]} → ${nextStepMap[action]}`,
    notifications,
  };
}

export function handleStructuredAction(
  tasks: Task[],
  taskId: string,
  summary: string,
  options: {
    comment?: string;
    nextStepSummary?: string;
    notifyRecipients?: Array<{ id?: string | null; role?: UserRole; title: string; detail: string }>;
    spawnManagerTask?: {
      kind: Task["kind"];
      stage: Task["stage"];
      title: string;
      description: string;
      targetRole?: Task["targetRole"];
      assigneeId?: string | null;
      priority?: Task["priority"];
    };
  },
  actor: TeamMember,
  nowIso = DEMO_NOW,
): WorkflowOutcome {
  const target = tasks.find((task) => task.id === taskId);
  if (!target) return { ok: false, error: "Задача не найдена" };

  const spawnedAssignee = options.spawnManagerTask
    ? getMemberById(options.spawnManagerTask.assigneeId ?? "u-mgr-1")
    : null;
  const computedNextStep =
    options.nextStepSummary ??
    (options.spawnManagerTask
      ? `Создана автоматическая задача «${options.spawnManagerTask.title}» → исполнитель: ${spawnedAssignee?.name ?? "Общая очередь"}.`
      : "Задача закрыта и перенесена в срез «Выполнено».");

  const next = updateTask(tasks, taskId, (task) => ({
    ...task,
    status: "done",
    assigneeId: task.assigneeId ?? actor.id,
    payload: {
      ...task.payload,
      nextStepSummary: computedNextStep,
    },
    history: [
      ...task.history,
      entry(
        actor,
        "action",
        summary,
        nowIso,
        options.comment?.trim() || undefined,
      ),
    ],
  }));

  const notifications: AppNotification[] = (options.notifyRecipients ?? []).map(
    (item) =>
      makeNotification(
        { id: item.id, role: item.role },
        item.title,
        item.detail,
        target.id,
        nowIso,
      ),
  );

  if (!options.spawnManagerTask) {
    return {
      ok: true,
      tasks: next,
      notice: `${summary} → ${computedNextStep}`,
      notifications,
    };
  }

  const createdId = nextId("task-next");
  const spawned: Task = {
    id: createdId,
    kind: options.spawnManagerTask.kind,
    origin: "auto",
    stage: options.spawnManagerTask.stage,
    title: options.spawnManagerTask.title,
    description: options.spawnManagerTask.description,
    status: "todo",
    priority: options.spawnManagerTask.priority ?? "normal",
    targetRole: options.spawnManagerTask.targetRole ?? "manager",
    assigneeId: options.spawnManagerTask.assigneeId ?? "u-mgr-1",
    createdById: "system",
    createdAt: nowIso,
    dueAt: addHours(nowIso, 24),
    rescheduleCount: 0,
    linkedTaskId: target.id,
    patientRefId: target.patientRefId,
    history: [
      entry(
        { id: "system", name: "Система" },
        "created",
        `Создано автоматически после действия: ${summary}`,
        nowIso,
      ),
    ],
  };

  if (spawned.assigneeId && spawned.assigneeId !== actor.id) {
    notifications.push(
      makeNotification(
        { id: spawned.assigneeId, role: spawned.targetRole },
        "Новая автоматическая задача",
        `${actor.name}: ${spawned.title}`,
        createdId,
        nowIso,
      ),
    );
  }

  return {
    ok: true,
    tasks: [spawned, ...next],
    createdTaskId: createdId,
    notice: `${summary} → ${computedNextStep}`,
    notifications,
  };
}
