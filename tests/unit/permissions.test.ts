import { describe, expect, it } from "vitest";
import {
  canCancelTask,
  canViewTask,
  cloneInitialTasks,
  findPatient,
  initialPatients,
  maskPatientForRole,
  matchesTaskSearch,
  teamMembers,
} from "../../src/entities/task";

const getUser = (id: string) =>
  teamMembers.find((member) => member.id === id)!;

describe("Role isolation and privacy masking", () => {
  const tasks = cloneInitialTasks();
  const manager = getUser("u-mgr-1");
  const assistant = getUser("u-ast-1");
  const surgeon = getUser("u-surgeon");
  const smm = getUser("u-smm-1");

  it("keeps leads without visible Patient ID", () => {
    const leads = initialPatients.filter((p) => p.id.startsWith("pat-lead-"));
    expect(leads.length).toBeGreaterThanOrEqual(3);
    for (const lead of leads) {
      expect(lead.patientId).toBeNull();
      const masked = maskPatientForRole(lead, "manager");
      expect(masked?.patientId).toBeNull();
    }
  });

  it("restricts assistant to assigned patients and strips all financial and private surgeon data", () => {
    const visible = tasks.filter((task) =>
      canViewTask(task, assistant, initialPatients),
    );
    expect(visible.length).toBeGreaterThan(0);
    for (const task of visible) {
      expect(task.targetRole).toBe("assistant");
      expect(task.assigneeId).toBe(assistant.id);
      const patient = findPatient(initialPatients, task.patientRefId);
      if (patient) {
        expect(patient.assignedAssistantIds).toContain(assistant.id);
        const masked = maskPatientForRole(patient, "assistant", task.kind);
        expect(masked?.clientFinance).toBeUndefined();
        expect(masked?.surgeonPrivateNote).toBeUndefined();
        expect(masked?.phone).toBeNull();
      }
    }
    const otherAssistantTask = tasks.find((task) => task.id === "t-ast-07")!;
    expect(canViewTask(otherAssistantTask, assistant, initialPatients)).toBe(
      false,
    );
  });

  it("shows client finance and shared queue to manager but hides surgeon private note", () => {
    const sharedQueueTask = tasks.find((task) => task.id === "t-mgr-02")!;
    expect(canViewTask(sharedQueueTask, manager, initialPatients)).toBe(true);
    const patient = findPatient(initialPatients, "pat-01")!;
    const masked = maskPatientForRole(patient, "manager");
    expect(masked?.clientFinance?.total).toBe(680000);
    expect(masked?.surgeonPrivateNote).toBeUndefined();
    expect(masked?.phone).toBe(patient.phone);
  });

  it("strips all PII from SMM and hides clinic/city for SMM_REVIEW_MEDIA", () => {
    const smmVisible = tasks.filter((task) =>
      canViewTask(task, smm, initialPatients),
    );
    expect(smmVisible.length).toBe(4);

    const reviewTask = tasks.find((task) => task.id === "t-smm-03")!;
    const reviewPatient = findPatient(
      initialPatients,
      reviewTask.patientRefId,
    )!;
    const maskedReview = maskPatientForRole(
      reviewPatient,
      "smm",
      "SMM_REVIEW_MEDIA",
    );
    expect(maskedReview?.displayName).toBe("Е. Р.");
    expect(maskedReview?.patientId).toBeNull();
    expect(maskedReview?.phone).toBeNull();
    expect(maskedReview?.clinic).toBeNull();
    expect(maskedReview?.city).toBeNull();
    expect(maskedReview?.clientFinance).toBeUndefined();
    expect(maskedReview?.surgeonPrivateNote).toBeUndefined();
    expect(maskedReview?.flags).toEqual([]);

    const shootTask = tasks.find((task) => task.id === "t-smm-01")!;
    const shootPatient = findPatient(initialPatients, shootTask.patientRefId)!;
    const maskedShoot = maskPatientForRole(
      shootPatient,
      "smm",
      "SMM_PLAN_SHOOT",
    );
    expect(maskedShoot?.displayName).toBe("Е. С.");
    expect(maskedShoot?.clinic).toBe("Olympus Clinic");
    expect(maskedShoot?.patientId).toBeNull();

    expect(matchesTaskSearch(shootTask, "Смирнова", smm, initialPatients)).toBe(
      false,
    );
    expect(matchesTaskSearch(shootTask, "PT-001245", smm, initialPatients)).toBe(
      false,
    );
    expect(matchesTaskSearch(shootTask, "551-20-11", smm, initialPatients)).toBe(
      false,
    );
    expect(
      matchesTaskSearch(shootTask, "Подтяжка с имплантами", smm, initialPatients),
    ).toBe(true);
    expect(matchesTaskSearch(shootTask, "исходник", smm, initialPatients)).toBe(
      true,
    );
  });

  it("allows only surgeon to cancel critical clinical tasks", () => {
    const watchTask = tasks.find((task) => task.id === "t-mgr-04")!;
    const labTask = tasks.find((task) => task.id === "t-sur-01")!;
    const approveTask = tasks.find((task) => task.id === "t-sur-03")!;

    expect(canCancelTask(watchTask, manager)).toBe(false);
    expect(canCancelTask(watchTask, assistant)).toBe(false);
    expect(canCancelTask(watchTask, surgeon)).toBe(true);
    expect(canCancelTask(labTask, surgeon)).toBe(true);
    expect(canCancelTask(approveTask, assistant)).toBe(false);
  });
});
