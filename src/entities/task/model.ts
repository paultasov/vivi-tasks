export const DEMO_NOW = "2026-12-23T11:00:00+03:00";

export type UserRole = "manager" | "assistant" | "surgeon" | "smm";

export type ClinicName = "Olympus Clinic" | "SOHO Clinic";
export type CityName = "Москва" | "Дубай";

export interface TeamMember {
  id: string;
  name: string;
  shortName: string;
  initials: string;
  role: UserRole;
  assistantPermissionLevel?: 1 | 2 | 3;
}

export type TaskStatus =
  | "todo"
  | "in_progress"
  | "waiting"
  | "done"
  | "cancelled";

export type TaskPriority = "critical" | "high" | "normal";

export type TaskOrigin = "auto" | "manual";

export type TaskStage =
  | "leads_consults"
  | "op_prep"
  | "labs"
  | "op_discharge"
  | "aftercare"
  | "content_media"
  | "general";

export type TaskKind =
  | "LEAD_NEW"
  | "LEAD_RETRY"
  | "LEAD_CALLBACK"
  | "CONSULT_PREP"
  | "CONSULT_NOSHOW"
  | "CONSULT_FOLLOWUP"
  | "OP_CHOOSE_IMPLANTS"
  | "OP_ORDER_IMPLANTS"
  | "OP_GARMENT_SIZE"
  | "OP_ORDER_GARMENT"
  | "OP_SUPPLIES"
  | "OP_DEPOSIT"
  | "OP_BALANCE"
  | "OP_ASSIGN_ASSISTANT"
  | "OP_CONFIRM_ASSISTANT"
  | "OP_SP_REVIEW"
  | "OP_DOCS_PREOP"
  | "OP_DOCS_POSTOP"
  | "NOTIFY_FAILED"
  | "LAB_ORG_MISSING"
  | "LAB_MED_REVIEW"
  | "DISCHARGE_PICK"
  | "DISCHARGE_ESCALATION"
  | "DISCHARGE_DO"
  | "DISCHARGE_SELF_CHECK"
  | "PROTOCOL_FILL"
  | "PROTOCOL_APPROVE"
  | "PREOP_PHOTO_CHECK"
  | "EXAM_PROTOCOL_FILL"
  | "EXAM_SCHEDULE"
  | "DRESSING_CONFIRM"
  | "EXAM_MISSED"
  | "PHOTO_CONTROL"
  | "CLINICAL_WATCH"
  | "MEDIA_DELETE_REQ"
  | "SMM_APPROVE_QUEUE"
  | "SMM_PLAN_SHOOT"
  | "SMM_UPLOAD_SHOOT"
  | "SMM_REVIEW_MEDIA"
  | "MANUAL";

export type PatientFlag =
  | "complication"
  | "high_control"
  | "vip"
  | "problematic";

export type PublicationCondition = "С лицом" | "Без лица" | "Скрыть тату";

export interface PatientFinance {
  total: number;
  deposit: number;
  balance: number;
  currency: "RUB" | "AED";
}

export interface PatientSummary {
  id: string;
  patientId: string | null;
  fullName: string;
  initials: string;
  phone: string;
  clinic: ClinicName;
  city: CityName;
  directionId: string;
  operationShortName: string;
  operationDate?: string;
  assignedManagerId: string;
  assignedAssistantIds: string[];
  flags: PatientFlag[];
  publicationConsent: {
    allowed: boolean;
    condition?: PublicationCondition;
  };
  clientFinance?: PatientFinance;
  surgeonPrivateNote?: string;
  medicalSummary?: string;
}

export interface MaskedPatientContext {
  id: string;
  displayName: string;
  patientId: string | null;
  phone: string | null;
  clinic: ClinicName | null;
  city: CityName | null;
  directionId: string;
  operationShortName: string;
  operationDate?: string;
  flags: PatientFlag[];
  publicationConsent?: {
    allowed: boolean;
    condition?: PublicationCondition;
  };
  clientFinance?: PatientFinance;
  surgeonPrivateNote?: string;
  medicalSummary?: string;
  isSmmMasked: boolean;
}

export type TaskHistoryType =
  | "created"
  | "status_changed"
  | "assigned"
  | "rescheduled"
  | "comment"
  | "action"
  | "auto_closed"
  | "cancelled";

export interface TaskHistoryEntry {
  id: string;
  at: string;
  actorId: string;
  actorName: string;
  type: TaskHistoryType;
  summary: string;
  reason?: string;
  privateToSurgeon?: boolean;
}

export interface Task {
  id: string;
  kind: TaskKind;
  origin: TaskOrigin;
  stage: TaskStage;
  title: string;
  description: string;
  status: TaskStatus;
  priority: TaskPriority;
  targetRole: UserRole;
  assigneeId: string | null;
  createdById: string | "system";
  createdAt: string;
  dueAt: string | null;
  rescheduleCount: number;
  isEscalation?: boolean;
  archived?: boolean;
  archivedAt?: string;
  linkedTaskId?: string;
  patientRefId: string | null;
  clinicOverride?: ClinicName;
  payload?: Record<string, unknown>;
  history: TaskHistoryEntry[];
}

export type TaskSliceId =
  | "my"
  | "queue"
  | "overdue"
  | "waiting"
  | "all_managers"
  | "review"
  | "decisions"
  | "team"
  | "shoots"
  | "media"
  | "done"
  | "archive";

export type TaskGrouping = "due" | "patient" | "stage";

export type KanbanGrouping = "status" | "due" | "stage";

export type TaskViewMode = "list" | "table" | "kanban";

export type TaskSortField =
  | "default"
  | "due"
  | "priority"
  | "title"
  | "patient"
  | "stage"
  | "status"
  | "assignee"
  | "createdAt";

export type TaskSortDir = "asc" | "desc";

export interface TaskSort {
  field: TaskSortField;
  dir: TaskSortDir;
}

export interface AppNotification {
  id: string;
  at: string;
  recipientRole?: UserRole;
  recipientId?: string | null;
  title: string;
  detail: string;
  taskId?: string;
  read: boolean;
}

export interface ImplantCatalogItem {
  id: string;
  brand: string;
  model: string;
  profile: string;
  volumeCc: number;
  label: string;
}

export interface SlaRule {
  id: string;
  title: string;
  trigger: string;
  timing: string;
  recipient: string;
  channel: string;
  enabled: boolean;
}

export type DueBucket =
  | "overdue"
  | "today"
  | "tomorrow"
  | "this_week"
  | "later"
  | "no_due";

export interface TaskFilters {
  query: string;
  stage: TaskStage | "";
  status: TaskStatus | "";
  priority: TaskPriority | "";
  assigneeId: string;
  clinic: ClinicName | "";
  directionId: string;
  origin: TaskOrigin | "";
}

export interface CreateTaskInput {
  title: string;
  description: string;
  stage: TaskStage;
  targetRole: UserRole;
  assigneeId: string | null;
  patientRefId: string | null;
  clinicOverride?: ClinicName;
  dueAt: string | null;
  priority: TaskPriority;
}
