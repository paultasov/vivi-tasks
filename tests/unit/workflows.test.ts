import { describe, expect, it } from "vitest";
import {
  archiveCompletedTasks,
  archiveTask,
  cancelTask,
  changeTaskStatus,
  cloneInitialTasks,
  completeTaskWithResult,
  createManualTask,
  DEMO_NOW,
  handleAssignAssistant,
  handleAssistantConfirm,
  handleDischargePick,
  handleLabMedDecision,
  handleLeadCallOutcome,
  handlePreferenceCardReturn,
  handleProtocolDecision,
  handleProtocolSubmit,
  handleSmmAction,
  initialPatients,
  reassignTask,
  reopenTaskWithReason,
  rescheduleTask,
  setWaitingWithReason,
  takeFromQueue,
  teamMembers,
  unarchiveTask,
  updatePatientNote,
} from "../../src/entities/task";

const getUser = (id: string) =>
  teamMembers.find((member) => member.id === id)!;

describe("Task workflows and cross-role cascades", () => {
  const manager = getUser("u-mgr-1");
  const assistant1 = getUser("u-ast-1");
  const assistant2 = getUser("u-ast-2");
  const surgeon = getUser("u-surgeon");
  const smm = getUser("u-smm-1");

  it("enforces mandatory reason on reschedule and increments rescheduleCount", () => {
    const tasks = cloneInitialTasks();
    const bad = rescheduleTask(
      tasks,
      "t-mgr-08",
      "2026-12-24T12:00:00+03:00",
      "   ",
      manager,
    );
    expect(bad.ok).toBe(false);

    const good = rescheduleTask(
      tasks,
      "t-mgr-08",
      "2026-12-24T12:00:00+03:00",
      "Поставщик уточняет наличие",
      manager,
    );
    expect(good.ok).toBe(true);
    if (!good.ok) return;
    const updated = good.tasks.find((t) => t.id === "t-mgr-08")!;
    expect(updated.rescheduleCount).toBe(1);
    expect(updated.dueAt).toBe("2026-12-24T12:00:00+03:00");
    expect(updated.history.at(-1)?.reason).toBe("Поставщик уточняет наличие");
  });

  it("enforces mandatory reason on cancel and protects critical clinical tasks", () => {
    const tasks = cloneInitialTasks();
    expect(cancelTask(tasks, "t-mgr-08", "", manager).ok).toBe(false);
    expect(cancelTask(tasks, "t-mgr-04", "Не актуально", manager).ok).toBe(false);
    const surgeonCancel = cancelTask(tasks, "t-mgr-04", "Флаг снят", surgeon);
    expect(surgeonCancel.ok).toBe(true);
  });

  it("requires a brief result when completing a task and records it in history", () => {
    const tasks = cloneInitialTasks();
    expect(completeTaskWithResult(tasks, "t-mgr-08", "   ", manager).ok).toBe(
      false,
    );
    const done = completeTaskWithResult(
      tasks,
      "t-mgr-08",
      "Импланты заказаны и подтверждена доставка на 24.12",
      manager,
    );
    expect(done.ok).toBe(true);
    if (!done.ok) return;
    const updated = done.tasks.find((t) => t.id === "t-mgr-08")!;
    expect(updated.status).toBe("done");
    expect(updated.history.at(-1)?.reason).toBe(
      "Импланты заказаны и подтверждена доставка на 24.12",
    );
  });

  it("blocks manual status change in shared queue until taken, and resets to todo on return", () => {
    const tasks = cloneInitialTasks();
    const blocked = changeTaskStatus(tasks, "t-mgr-02", "in_progress", manager);
    expect(blocked.ok).toBe(false);

    const res = takeFromQueue(tasks, "t-mgr-02", manager);
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    const updated = res.tasks.find((t) => t.id === "t-mgr-02")!;
    expect(updated.assigneeId).toBe(manager.id);
    expect(updated.status).toBe("in_progress");

    const allowed = changeTaskStatus(res.tasks, "t-mgr-02", "waiting", manager);
    expect(allowed.ok).toBe(true);

    const returned = reassignTask(res.tasks, "t-mgr-02", null, manager);
    expect(returned.ok).toBe(true);
    if (!returned.ok) return;
    const queued = returned.tasks.find((t) => t.id === "t-mgr-02")!;
    expect(queued.assigneeId).toBeNull();
    expect(queued.status).toBe("todo");
    expect(queued.history.at(-1)?.summary).toContain("Возвращено в общую очередь");
  });

  it("progresses lead no-answer attempts 1/3 -> 2/3 -> 3/3 -> auto-closed", () => {
    let tasks = cloneInitialTasks();
    const r1 = handleLeadCallOutcome(tasks, "t-mgr-02", "no_answer", {}, manager, DEMO_NOW);
    expect(r1.ok).toBe(true);
    if (!r1.ok) return;
    tasks = r1.tasks;
    expect(tasks.find((t) => t.id === "t-mgr-02")?.payload?.attempt).toBe(2);

    const r2 = handleLeadCallOutcome(tasks, "t-mgr-02", "no_answer", {}, manager, DEMO_NOW);
    expect(r2.ok).toBe(true);
    if (!r2.ok) return;
    tasks = r2.tasks;
    expect(tasks.find((t) => t.id === "t-mgr-02")?.payload?.attempt).toBe(3);

    const r3 = handleLeadCallOutcome(tasks, "t-mgr-02", "no_answer", {}, manager, DEMO_NOW);
    expect(r3.ok).toBe(true);
    if (!r3.ok) return;
    const finalTask = r3.tasks.find((t) => t.id === "t-mgr-02")!;
    expect(finalTask.status).toBe("done");
    expect(finalTask.payload?.result).toBe("Нет связи");
  });

  it("cascades discharge pick across surgeon, manager escalation, and assistant", () => {
    const tasks = cloneInitialTasks();
    const res = handleDischargePick(
      tasks,
      "t-sur-05",
      "assistant",
      assistant1.id,
      surgeon,
    );
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.tasks.find((t) => t.id === "t-sur-05")?.status).toBe("done");
    expect(res.tasks.find((t) => t.id === "t-mgr-05")?.status).toBe("done");
    const created = res.tasks.find((t) => t.id === res.createdTaskId)!;
    expect(created.kind).toBe("DISCHARGE_DO");
    expect(created.assigneeId).toBe(assistant1.id);
    expect(created.status).toBe("todo");
  });

  it("assigns assistant and reopens manager task if assistant declines", () => {
    const tasks = cloneInitialTasks();
    const assigned = handleAssignAssistant(
      tasks,
      "t-mgr-07",
      assistant2.id,
      manager,
    );
    expect(assigned.ok).toBe(true);
    if (!assigned.ok) return;
    const confirmId = assigned.createdTaskId!;
    expect(assigned.tasks.find((t) => t.id === "t-mgr-07")?.status).toBe("done");
    expect(assigned.tasks.find((t) => t.id === confirmId)?.assigneeId).toBe(
      assistant2.id,
    );

    const declined = handleAssistantConfirm(
      assigned.tasks,
      confirmId,
      "decline",
      "Занята на другой операции",
      assistant2,
    );
    expect(declined.ok).toBe(true);
    if (!declined.ok) return;
    const reopened = declined.tasks.find((t) => t.id === "t-mgr-07")!;
    expect(reopened.status).toBe("todo");
    expect(reopened.isEscalation).toBe(true);
  });

  it("handles protocol submission, surgeon approval, and return with comment", () => {
    const tasks = cloneInitialTasks();
    const submitted = handleProtocolSubmit(
      tasks,
      "t-ast-04",
      2,
      "Протокол заполнен",
      assistant1,
    );
    expect(submitted.ok).toBe(true);
    if (!submitted.ok) return;
    expect(submitted.tasks.find((t) => t.id === "t-ast-04")?.status).toBe(
      "waiting",
    );
    const approveId = submitted.createdTaskId!;

    const returned = handleProtocolDecision(
      submitted.tasks,
      approveId,
      "return",
      "Уточните объём дренажей",
      surgeon,
    );
    expect(returned.ok).toBe(true);
    if (!returned.ok) return;
    expect(returned.tasks.find((t) => t.id === "t-ast-04")?.status).toBe("todo");

    const approved = handleProtocolDecision(
      tasks,
      "t-sur-03",
      "approve",
      "",
      surgeon,
    );
    expect(approved.ok).toBe(true);
    if (!approved.ok) return;
    expect(approved.tasks.find((t) => t.id === "t-sur-03")?.status).toBe("done");
    expect(approved.tasks.find((t) => t.id === "t-ast-06")?.status).toBe("done");

    const carteBlanche = handleProtocolSubmit(
      tasks,
      "t-ast-04",
      3,
      "Утверждено самостоятельно",
      assistant1,
    );
    expect(carteBlanche.ok).toBe(true);
    if (!carteBlanche.ok) return;
    expect(carteBlanche.tasks.find((t) => t.id === "t-ast-04")?.status).toBe(
      "done",
    );
  });

  it("creates manager lab retest task when surgeon selects retest", () => {
    const tasks = cloneInitialTasks();
    const res = handleLabMedDecision(
      tasks,
      "t-sur-01",
      "retest",
      "Пересдать D-димер и ферритин",
      surgeon,
    );
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.tasks.find((t) => t.id === "t-sur-01")?.status).toBe("waiting");
    const created = res.tasks.find((t) => t.id === res.createdTaskId)!;
    expect(created.kind).toBe("LAB_ORG_MISSING");
    expect(created.targetRole).toBe("manager");
  });

  it("handles SMM shoot planning and manual task creation", () => {
    const tasks = cloneInitialTasks();
    expect(handleSmmAction(tasks, "t-smm-01", "skip_shoot", "", smm).ok).toBe(
      false,
    );
    const planned = handleSmmAction(tasks, "t-smm-01", "plan_shoot", "", smm);
    expect(planned.ok).toBe(true);
    if (!planned.ok) return;
    expect(planned.tasks.find((t) => t.id === "t-smm-01")?.status).toBe("done");

    const manual = createManualTask(
      tasks,
      {
        title: "Проверить расходники",
        description: "",
        stage: "general",
        targetRole: "manager",
        assigneeId: null,
        patientRefId: null,
        clinicOverride: "Olympus Clinic",
        dueAt: null,
        priority: "normal",
      },
      manager,
    );
    expect(manual.ok).toBe(true);
    if (!manual.ok) return;
    expect(manual.tasks[0].origin).toBe("manual");
    expect(manual.tasks[0].assigneeId).toBeNull();
    expect(planned.notifications?.length).toBe(2);
    expect(
      planned.tasks.find((t) => t.id === "t-smm-01")?.payload?.nextStepSummary,
    ).toBeTruthy();
  });

  it("requires rework reason on reopen, notifies assignee, and supports surgeon reassignment", () => {
    const tasks = cloneInitialTasks();
    const completed = completeTaskWithResult(
      tasks,
      "t-mgr-08",
      "Заказано",
      manager,
    );
    expect(completed.ok).toBe(true);
    if (!completed.ok) return;

    expect(
      reopenTaskWithReason(
        completed.tasks,
        "t-mgr-08",
        "in_progress",
        "   ",
        undefined,
        surgeon,
      ).ok,
    ).toBe(false);

    const reopened = reopenTaskWithReason(
      completed.tasks,
      "t-mgr-08",
      "in_progress",
      "Уточнить серийный номер запасной пары",
      "u-mgr-2",
      surgeon,
    );
    expect(reopened.ok).toBe(true);
    if (!reopened.ok) return;
    const task = reopened.tasks.find((t) => t.id === "t-mgr-08")!;
    expect(task.status).toBe("in_progress");
    expect(task.assigneeId).toBe("u-mgr-2");
    expect(reopened.notifications?.some((n) => n.recipientId === "u-mgr-2")).toBe(
      true,
    );
  });

  it("requires reason for waiting status, preference card return, and lab medical question", () => {
    const tasks = cloneInitialTasks();
    expect(setWaitingWithReason(tasks, "t-mgr-08", " ", manager).ok).toBe(false);
    const waiting = setWaitingWithReason(
      tasks,
      "t-mgr-08",
      "Ждём счёт от поставщика",
      manager,
    );
    expect(waiting.ok).toBe(true);
    if (!waiting.ok) return;
    expect(waiting.tasks.find((t) => t.id === "t-mgr-08")?.status).toBe("waiting");

    expect(handlePreferenceCardReturn(tasks, "t-sur-04", "", surgeon).ok).toBe(
      false,
    );
    const spReturn = handlePreferenceCardReturn(
      tasks,
      "t-sur-04",
      "Добавить нити Prolene 5-0",
      surgeon,
    );
    expect(spReturn.ok).toBe(true);
    if (!spReturn.ok) return;
    expect(spReturn.tasks.find((t) => t.id === "t-sur-04")?.status).toBe(
      "waiting",
    );
    expect(spReturn.tasks.find((t) => t.id === spReturn.createdTaskId)?.targetRole).toBe(
      "manager",
    );

    expect(
      handleLabMedDecision(tasks, "t-sur-01", "question", " ", surgeon).ok,
    ).toBe(false);
    const question = handleLabMedDecision(
      tasks,
      "t-sur-01",
      "question",
      "Риск тромбоза, предупредить пациента о переносе",
      surgeon,
    );
    expect(question.ok).toBe(true);
    if (!question.ok) return;
    expect(question.tasks.find((t) => t.id === question.createdTaskId)?.targetRole).toBe(
      "manager",
    );
  });

  it("archives single/all completed tasks and unarchives them", () => {
    const tasks = cloneInitialTasks();
    expect(archiveTask(tasks, "t-mgr-08", manager).ok).toBe(false);
    const done = completeTaskWithResult(tasks, "t-mgr-08", "Готово", manager);
    expect(done.ok).toBe(true);
    if (!done.ok) return;

    const archived = archiveTask(done.tasks, "t-mgr-08", manager);
    expect(archived.ok).toBe(true);
    if (!archived.ok) return;
    expect(archived.tasks.find((t) => t.id === "t-mgr-08")?.archived).toBe(true);

    const restored = unarchiveTask(archived.tasks, "t-mgr-08", manager);
    expect(restored.ok).toBe(true);
    if (!restored.ok) return;
    expect(restored.tasks.find((t) => t.id === "t-mgr-08")?.archived).toBe(false);

    const bulk = archiveCompletedTasks(restored.tasks, ["t-mgr-08"], manager);
    expect(bulk.ok).toBe(true);
    if (!bulk.ok) return;
    expect(bulk.tasks.find((t) => t.id === "t-mgr-08")?.archived).toBe(true);
  });

  it("allows only surgeon to edit medical summary and private note with privacy-scoped history", () => {
    const tasks = cloneInitialTasks();
    const patients = initialPatients.map((p) => ({ ...p }));
    const patientId = patients[0].id;
    expect(
      updatePatientNote(
        patients,
        tasks,
        patientId,
        "t-sur-04",
        "surgeonPrivateNote",
        "Секрет",
        manager,
      ).ok,
    ).toBe(false);

    const res = updatePatientNote(
      patients,
      tasks,
      patientId,
      "t-sur-04",
      "surgeonPrivateNote",
      "Особый контроль рубца",
      surgeon,
    );
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.patients.find((p) => p.id === patientId)?.surgeonPrivateNote).toBe(
      "Особый контроль рубца",
    );
    const lastEntry = res.tasks
      .find((t) => t.id === "t-sur-04")
      ?.history.at(-1);
    expect(lastEntry?.privateToSurgeon).toBe(true);
  });
});
