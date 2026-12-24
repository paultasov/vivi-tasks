import { getMemberById } from "./catalog";
import { canCancelTask, canReopenTask, canRescheduleTask } from "./permissions";
import {
  DEMO_NOW,
  type CreateTaskInput,
  type Task,
  type TaskHistoryEntry,
  type TaskStatus,
  type TeamMember,
} from "./model";

export interface WorkflowResult {
  ok: true;
  tasks: Task[];
  createdTaskId?: string;
  notice?: string;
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
): TaskHistoryEntry {
  return {
    id: nextId("h"),
    at: nowIso,
    actorId: actor.id,
    actorName: actor.name,
    type,
    summary,
    ...(reason ? { reason } : {}),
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
  return {
    ok: true,
    tasks: next,
    notice: returningToQueue
      ? "Задача возвращена в общую очередь"
      : `Исполнитель изменён: ${nextName}`,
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
    notice: "Срок задачи перенесён",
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
    return { ok: true, tasks: next, notice: "Повторный звонок запланирован" };
  }

  if (currentAttempt >= 3) {
    const next = updateTask(tasks, taskId, (task) => ({
      ...task,
      status: "done",
      assigneeId: task.assigneeId ?? actor.id,
      payload: { ...task.payload, attempt: 3, result: "Нет связи" },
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
      notice: "После 3-й попытки задача закрыта со статусом «Нет связи»",
    };
  }

  const nextAttempt = currentAttempt + 1;
  const nextDue = nextAttempt === 2 ? addHours(nowIso, 3) : tomorrowAt10(nowIso);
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
        `Попытка ${currentAttempt}/3: не ответил → запланирована попытка ${nextAttempt}/3`,
        nowIso,
      ),
    ],
  }));
  return {
    ok: true,
    tasks: next,
    notice: `Запланирована попытка ${nextAttempt}/3`,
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

  return {
    ok: true,
    tasks: [followUp, ...next],
    createdTaskId: createdId,
    notice: `Ответственный выбран: ${choiceLabel}`,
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

  return {
    ok: true,
    tasks: [confirmTask, ...next],
    createdTaskId: createdId,
    notice: `Ассистент ${assistant.name} назначен, отправлен запрос подтверждения`,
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
    notice: "Протокол отправлен на проверку хирургу",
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

  if (decision === "approve") {
    const note = reason.trim() || undefined;
    let next = updateTask(tasks, taskId, (task) => ({
      ...task,
      status: "done",
      payload: { ...task.payload, protocolStatus: "Утверждён" },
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
    return { ok: true, tasks: next, notice: "Протокол утверждён" };
  }

  const trimmed = reason.trim();
  if (!trimmed) {
    return { ok: false, error: "Укажите комментарий, что нужно доработать" };
  }

  let next = updateTask(tasks, taskId, (task) => ({
    ...task,
    status: "done",
    payload: { ...task.payload, protocolStatus: "Возвращён", returnReason: trimmed },
    history: [
      ...task.history,
      entry(actor, "action", "Протокол возвращён ассистенту на доработку", nowIso, trimmed),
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
    notice: "Протокол возвращён ассистенту на доработку",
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
      payload: { ...task.payload, decision: "Требуется досдать", surgeonNote: trimmed },
      history: [
        ...task.history,
        entry(actor, "action", "Назначена досдача анализов", nowIso, trimmed),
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
      notice: "Создана задача менеджеру на досдачу анализов",
    };
  }

  if (decision === "question") {
    const next = updateTask(tasks, taskId, (task) => ({
      ...task,
      status: "in_progress",
      priority: "critical",
      history: [
        ...task.history,
        entry(
          actor,
          "action",
          "Операция переведена в статус «Есть медицинский вопрос»",
          nowIso,
          comment.trim() || undefined,
        ),
      ],
    }));
    return { ok: true, tasks: next, notice: "Отмечен медицинский вопрос" };
  }

  const label =
    decision === "approved"
      ? "Анализы проверены и одобрены"
      : "Отклонение признано допустимым, допуск выдан";
  const next = updateTask(tasks, taskId, (task) => ({
    ...task,
    status: "done",
    history: [
      ...task.history,
      entry(actor, "action", label, nowIso, comment.trim() || undefined),
    ],
  }));
  return { ok: true, tasks: next, notice: label };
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
    plan_shoot: "Съёмка операции запланирована (отметка видна хирургу и менеджеру)",
    skip_shoot: "Съёмка пропущена",
    upload_shoot: "Материалы съёмки загружены и отправлены хирургу",
    review_done: "Материалы приняты в работу и скачаны",
  };
  const next = updateTask(tasks, taskId, (task) => ({
    ...task,
    status: "done",
    payload: {
      ...task.payload,
      shootStatus: action === "plan_shoot" ? "Запланирована" : task.payload?.shootStatus,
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
  return { ok: true, tasks: next, notice: summaryMap[action] };
}

export function handleStructuredAction(
  tasks: Task[],
  taskId: string,
  summary: string,
  options: {
    comment?: string;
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

  const next = updateTask(tasks, taskId, (task) => ({
    ...task,
    status: "done",
    assigneeId: task.assigneeId ?? actor.id,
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

  if (!options.spawnManagerTask) {
    return { ok: true, tasks: next, notice: summary };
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

  return {
    ok: true,
    tasks: [spawned, ...next],
    createdTaskId: createdId,
    notice: summary,
  };
}
