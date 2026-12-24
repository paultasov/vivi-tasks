import type {
  ClinicName,
  PatientFlag,
  TaskPriority,
  TaskStage,
  TaskStatus,
  TeamMember,
  UserRole,
} from "./model";

export const surgicalDirections = [
  {
    id: "rhinoplasty",
    name: "Ринопластика",
    operations: [
      { id: "rhinoplasty-primary", name: "Первичная ринопластика" },
      { id: "rhinoplasty-secondary", name: "Вторичная ринопластика" },
    ],
  },
  {
    id: "mammoplasty",
    name: "Маммопластика",
    operations: [
      { id: "mammoplasty-augmentation", name: "Увеличение" },
      { id: "mammoplasty-lift", name: "Подтяжка" },
      { id: "mammoplasty-reduction", name: "Уменьшение" },
      { id: "mammoplasty-lift-with-implants", name: "Подтяжка с имплантами" },
      { id: "mammoplasty-implant-replacement", name: "Замена имплантов" },
      { id: "mammoplasty-gynecomastia", name: "Гинекомастия" },
    ],
  },
  {
    id: "lipo-abdomino-bodylift",
    name: "Липо / абдомино / бодилифт",
    operations: [
      { id: "lipo-liposuction", name: "Липосакция" },
      { id: "lipo-abdominoplasty", name: "Абдоминопластика" },
      { id: "lipo-lower-bodylift", name: "Нижний бодилифт" },
    ],
  },
  {
    id: "face-neck",
    name: "Лицо / шея",
    operations: [
      { id: "face-facelift", name: "Подтяжка лица" },
      { id: "face-temple-lift", name: "Подтяжка висков" },
      { id: "face-brow-lift", name: "Подтяжка бровей" },
      { id: "face-eyelids", name: "Верхние и нижние веки" },
      { id: "face-fox-eyes", name: "Лисьи глаза" },
      { id: "face-ears", name: "Уши" },
    ],
  },
  {
    id: "body",
    name: "Тело",
    operations: [
      { id: "body-brachioplasty", name: "Брахиопластика" },
      { id: "body-femoroplasty", name: "Феморопластика" },
      { id: "body-cruroplasty", name: "Круропластика" },
      { id: "body-buttock-thigh-lift", name: "Подтяжка ягодиц и бёдер" },
      { id: "body-upper-bodylift", name: "Верхний бодилифт" },
      { id: "body-gynecomastia", name: "Гинекомастия" },
    ],
  },
  {
    id: "intimate",
    name: "Интимная пластика",
    operations: [{ id: "intimate-general", name: "Интимная пластика" }],
  },
] as const;

export type DirectionId = (typeof surgicalDirections)[number]["id"];

export const directionName = (id: string) =>
  surgicalDirections.find((d) => d.id === id)?.name ?? "";

export const clinics: ReadonlyArray<{ name: ClinicName; city: "Москва" | "Дубай" }> = [
  { name: "Olympus Clinic", city: "Москва" },
  { name: "SOHO Clinic", city: "Дубай" },
];

export const teamMembers: TeamMember[] = [
  {
    id: "u-mgr-1",
    name: "Мария Соколова",
    shortName: "Мария",
    initials: "МС",
    role: "manager",
  },
  {
    id: "u-mgr-2",
    name: "Анна Волкова",
    shortName: "Анна",
    initials: "АВ",
    role: "manager",
  },
  {
    id: "u-ast-1",
    name: "Анна Кузнецова",
    shortName: "Анна Кузнецова",
    initials: "АК",
    role: "assistant",
    assistantPermissionLevel: 2,
  },
  {
    id: "u-ast-2",
    name: "Ольга Белова",
    shortName: "Ольга Белова",
    initials: "ОБ",
    role: "assistant",
    assistantPermissionLevel: 2,
  },
  {
    id: "u-surgeon",
    name: "Николай Григоряк",
    shortName: "Николай Григоряк",
    initials: "НГ",
    role: "surgeon",
  },
  {
    id: "u-smm-1",
    name: "Елена Морозова",
    shortName: "Елена",
    initials: "ЕМ",
    role: "smm",
  },
];

export const demoUserIds = [
  "u-mgr-1",
  "u-mgr-2",
  "u-ast-1",
  "u-surgeon",
  "u-smm-1",
] as const;

export const demoUsers: TeamMember[] = demoUserIds
  .map((id) => teamMembers.find((member) => member.id === id))
  .filter((member): member is TeamMember => Boolean(member));

export const getMemberById = (id: string | null) =>
  id ? (teamMembers.find((member) => member.id === id) ?? null) : null;

export const roleLabels: Record<UserRole, string> = {
  manager: "Менеджер",
  assistant: "Ассистент",
  surgeon: "Хирург",
  smm: "SMM",
};

export const roleSubtitles: Record<UserRole, string> = {
  manager: "Организационные задачи, общая очередь и координация пациентов",
  assistant: "Только назначенные вам пациенты и клинические задачи",
  surgeon: "Личные клинические решения и контроль задач команды",
  smm: "Съёмки операций с согласием и разбор переданных материалов",
};

export const statusLabels: Record<TaskStatus, string> = {
  todo: "К выполнению",
  in_progress: "В работе",
  waiting: "Ждёт ответа",
  done: "Выполнена",
  cancelled: "Отменена",
};

export const priorityLabels: Record<TaskPriority, string> = {
  critical: "Критический",
  high: "Высокий",
  normal: "Обычный",
};

export const stageLabels: Record<TaskStage, string> = {
  leads_consults: "Лиды и консультации",
  op_prep: "Подготовка к операции",
  labs: "Анализы",
  op_discharge: "Операция и выписка",
  aftercare: "Осмотры и aftercare",
  content_media: "Контент и медиа",
  general: "Общие задачи",
};

export const stageOrder: TaskStage[] = [
  "leads_consults",
  "op_prep",
  "labs",
  "op_discharge",
  "aftercare",
  "content_media",
  "general",
];

export const flagLabels: Record<PatientFlag, string> = {
  complication: "Осложнение",
  high_control: "Повышенный контроль",
  vip: "VIP",
  problematic: "Проблемный",
};
