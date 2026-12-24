import { teamMembers } from "./catalog";
import type {
  MaskedPatientContext,
  PatientSummary,
  Task,
  TaskKind,
  TeamMember,
  UserRole,
} from "./model";

const CRITICAL_CLINICAL_KINDS: ReadonlySet<TaskKind> = new Set([
  "CLINICAL_WATCH",
  "PROTOCOL_APPROVE",
  "LAB_MED_REVIEW",
]);

export function findPatient(
  patients: PatientSummary[],
  patientRefId: string | null,
): PatientSummary | null {
  if (!patientRefId) return null;
  return patients.find((patient) => patient.id === patientRefId) ?? null;
}

export function canViewTask(
  task: Task,
  user: TeamMember,
  patients: PatientSummary[],
): boolean {
  if (user.role === "surgeon") return true;
  if (user.role === "manager") return task.targetRole === "manager";
  const patient = findPatient(patients, task.patientRefId);
  if (user.role === "assistant") {
    if (task.targetRole !== "assistant") return false;
    if (task.assigneeId !== user.id) return false;
    if (patient && !patient.assignedAssistantIds.includes(user.id)) {
      return false;
    }
    return true;
  }
  if (user.role === "smm") {
    if (task.targetRole !== "smm") return false;
    if (patient && !patient.publicationConsent.allowed) return false;
    return true;
  }
  return false;
}

export function maskPatientForRole(
  patient: PatientSummary | null,
  role: UserRole,
  taskKind?: TaskKind,
): MaskedPatientContext | null {
  if (!patient) return null;

  if (role === "smm") {
    if (!patient.publicationConsent.allowed) return null;
    const hideLocation = taskKind === "SMM_REVIEW_MEDIA";
    return {
      id: patient.id,
      displayName: patient.initials,
      patientId: null,
      phone: null,
      clinic: hideLocation ? null : patient.clinic,
      city: hideLocation ? null : patient.city,
      directionId: patient.directionId,
      operationShortName: patient.operationShortName,
      operationDate: patient.operationDate,
      flags: [],
      publicationConsent: { ...patient.publicationConsent },
      isSmmMasked: true,
    };
  }

  if (role === "assistant") {
    return {
      id: patient.id,
      displayName: patient.fullName,
      patientId: patient.patientId,
      phone: null,
      clinic: patient.clinic,
      city: patient.city,
      directionId: patient.directionId,
      operationShortName: patient.operationShortName,
      operationDate: patient.operationDate,
      flags: [...patient.flags],
      medicalSummary: patient.medicalSummary,
      isSmmMasked: false,
    };
  }

  if (role === "manager") {
    return {
      id: patient.id,
      displayName: patient.fullName,
      patientId: patient.patientId,
      phone: patient.phone,
      clinic: patient.clinic,
      city: patient.city,
      directionId: patient.directionId,
      operationShortName: patient.operationShortName,
      operationDate: patient.operationDate,
      flags: [...patient.flags],
      clientFinance: patient.clientFinance
        ? { ...patient.clientFinance }
        : undefined,
      isSmmMasked: false,
    };
  }

  return {
    id: patient.id,
    displayName: patient.fullName,
    patientId: patient.patientId,
    phone: patient.phone,
    clinic: patient.clinic,
    city: patient.city,
    directionId: patient.directionId,
    operationShortName: patient.operationShortName,
    operationDate: patient.operationDate,
    flags: [...patient.flags],
    publicationConsent: { ...patient.publicationConsent },
    clientFinance: patient.clientFinance
      ? { ...patient.clientFinance }
      : undefined,
    surgeonPrivateNote: patient.surgeonPrivateNote,
    medicalSummary: patient.medicalSummary,
    isSmmMasked: false,
  };
}

export function canTakeFromQueue(task: Task, user: TeamMember): boolean {
  if (task.assigneeId !== null) return false;
  if (task.status === "done" || task.status === "cancelled") return false;
  return user.role === "surgeon" || user.role === task.targetRole;
}

export function canReassignTask(task: Task, user: TeamMember): boolean {
  if (task.status === "done" || task.status === "cancelled") return false;
  if (user.role === "surgeon") return true;
  if (user.role === "manager" && task.targetRole === "manager") return true;
  return false;
}

export function getAssignableMembers(
  task: Task,
  user: TeamMember,
): TeamMember[] {
  if (!canReassignTask(task, user)) return [];
  if (user.role === "surgeon") {
    return teamMembers.filter(
      (member) =>
        member.role === task.targetRole ||
        (task.targetRole === "manager" && member.role === "surgeon") ||
        (task.kind === "MANUAL" && true),
    );
  }
  return teamMembers.filter((member) => member.role === "manager");
}

export function canCancelTask(task: Task, user: TeamMember): boolean {
  if (task.status === "done" || task.status === "cancelled") return false;
  if (CRITICAL_CLINICAL_KINDS.has(task.kind)) {
    return user.role === "surgeon";
  }
  if (user.role === "surgeon") return true;
  if (user.role === "manager" && task.targetRole === "manager") return true;
  return task.assigneeId === user.id;
}

export function canRescheduleTask(task: Task, user: TeamMember): boolean {
  if (task.status === "done" || task.status === "cancelled") return false;
  if (user.role === "surgeon") return true;
  if (user.role === "manager" && task.targetRole === "manager") return true;
  return task.assigneeId === user.id;
}

export function canReopenTask(task: Task, user: TeamMember): boolean {
  if (task.status !== "done") return false;
  return user.role === "surgeon" || task.origin === "manual";
}

export function getCreatableAssignees(user: TeamMember): {
  allowQueue: boolean;
  members: TeamMember[];
} {
  if (user.role === "surgeon") {
    return { allowQueue: true, members: [...teamMembers] };
  }
  if (user.role === "manager") {
    return {
      allowQueue: true,
      members: teamMembers.filter((member) => member.role === "manager"),
    };
  }
  return {
    allowQueue: false,
    members: [user],
  };
}

export function getVisiblePatientsForCreation(
  patients: PatientSummary[],
  user: TeamMember,
): MaskedPatientContext[] {
  if (user.role === "smm") {
    return patients
      .filter((patient) => patient.publicationConsent.allowed && patient.operationDate)
      .map((patient) => maskPatientForRole(patient, "smm", "SMM_PLAN_SHOOT"))
      .filter((item): item is MaskedPatientContext => item !== null);
  }
  if (user.role === "assistant") {
    return patients
      .filter((patient) => patient.assignedAssistantIds.includes(user.id))
      .map((patient) => maskPatientForRole(patient, "assistant"))
      .filter((item): item is MaskedPatientContext => item !== null);
  }
  return patients
    .map((patient) => maskPatientForRole(patient, user.role))
    .filter((item): item is MaskedPatientContext => item !== null);
}

export function matchesTaskSearch(
  task: Task,
  query: string,
  user: TeamMember,
  patients: PatientSummary[],
): boolean {
  const normalized = query.trim().toLocaleLowerCase("ru-RU");
  if (!normalized) return true;

  const patient = findPatient(patients, task.patientRefId);
  const masked = maskPatientForRole(patient, user.role, task.kind);

  if (user.role === "smm") {
    const surgeonComment =
      typeof task.payload?.surgeonComment === "string"
        ? task.payload.surgeonComment
        : "";
    const haystack = [
      task.title,
      task.description,
      masked?.operationShortName ?? "",
      surgeonComment,
    ]
      .join(" ")
      .toLocaleLowerCase("ru-RU");
    return haystack.includes(normalized);
  }

  const haystack = [
    task.title,
    task.description,
    masked?.displayName ?? "",
    masked?.patientId ?? "",
    masked?.phone ?? "",
    masked?.operationShortName ?? "",
    masked?.clinic ?? task.clinicOverride ?? "",
  ]
    .join(" ")
    .toLocaleLowerCase("ru-RU");
  return haystack.includes(normalized);
}
