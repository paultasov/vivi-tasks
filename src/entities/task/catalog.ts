import type {
  ClinicName,
  ImplantCatalogItem,
  PatientFlag,
  SlaRule,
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

export const implantCatalog: ImplantCatalogItem[] = [
  {
    id: "imp-mentor-xtra-295-mp",
    brand: "Mentor",
    model: "MemoryGel Xtra",
    profile: "Moderate Plus",
    volumeCc: 295,
    label: "Mentor MemoryGel Xtra 295cc Moderate Plus",
  },
  {
    id: "imp-mentor-xtra-325-mp",
    brand: "Mentor",
    model: "MemoryGel Xtra",
    profile: "Moderate Plus",
    volumeCc: 325,
    label: "Mentor MemoryGel Xtra 325cc Moderate Plus",
  },
  {
    id: "imp-mentor-xtra-350-mp",
    brand: "Mentor",
    model: "MemoryGel Xtra",
    profile: "Moderate Plus",
    volumeCc: 350,
    label: "Mentor MemoryGel Xtra 350cc Moderate Plus",
  },
  {
    id: "imp-mentor-xtra-370-hp",
    brand: "Mentor",
    model: "MemoryGel Xtra",
    profile: "High Profile",
    volumeCc: 370,
    label: "Mentor MemoryGel Xtra 370cc High Profile",
  },
  {
    id: "imp-mentor-hp-300",
    brand: "Mentor",
    model: "MemoryGel",
    profile: "High Profile",
    volumeCc: 300,
    label: "Mentor MemoryGel 300cc High Profile",
  },
  {
    id: "imp-mentor-hp-325",
    brand: "Mentor",
    model: "MemoryGel",
    profile: "High Profile",
    volumeCc: 325,
    label: "Mentor MemoryGel 325cc High Profile",
  },
  {
    id: "imp-mentor-cpg-330",
    brand: "Mentor",
    model: "CPG Cohesive III",
    profile: "Moderate Height / Moderate Plus",
    volumeCc: 330,
    label: "Mentor CPG Cohesive III 330cc Moderate Plus",
  },
  {
    id: "imp-motiva-ergo-275-demi",
    brand: "Motiva",
    model: "Ergonomix",
    profile: "Demi",
    volumeCc: 275,
    label: "Motiva Ergonomix 275cc Demi",
  },
  {
    id: "imp-motiva-ergo-300-full",
    brand: "Motiva",
    model: "Ergonomix",
    profile: "Full",
    volumeCc: 300,
    label: "Motiva Ergonomix 300cc Full",
  },
  {
    id: "imp-motiva-ergo-320-full",
    brand: "Motiva",
    model: "Ergonomix",
    profile: "Full",
    volumeCc: 320,
    label: "Motiva Ergonomix 320cc Full",
  },
  {
    id: "imp-motiva-ergo-340-full",
    brand: "Motiva",
    model: "Ergonomix",
    profile: "Full",
    volumeCc: 340,
    label: "Motiva Ergonomix 340cc Full",
  },
  {
    id: "imp-motiva-ergo-360-corse",
    brand: "Motiva",
    model: "Ergonomix",
    profile: "Corsé",
    volumeCc: 360,
    label: "Motiva Ergonomix 360cc Corsé",
  },
  {
    id: "imp-motiva-round-355-full",
    brand: "Motiva",
    model: "Round",
    profile: "Full",
    volumeCc: 355,
    label: "Motiva Round 355cc Full",
  },
  {
    id: "imp-polytech-meme-285-mp",
    brand: "Polytech",
    model: "Même MESMO",
    profile: "Moderate",
    volumeCc: 285,
    label: "Polytech Même MESMO 285cc Moderate",
  },
  {
    id: "imp-polytech-meme-315-hp",
    brand: "Polytech",
    model: "Même MESMO",
    profile: "High",
    volumeCc: 315,
    label: "Polytech Même MESMO 315cc High",
  },
  {
    id: "imp-polytech-opticon-335-hp",
    brand: "Polytech",
    model: "Opticon Microthane",
    profile: "High",
    volumeCc: 335,
    label: "Polytech Opticon Microthane 335cc High",
  },
  {
    id: "imp-sebbin-305-mp",
    brand: "Sebbin",
    model: "Purity Round",
    profile: "Moderate",
    volumeCc: 305,
    label: "Sebbin Purity Round 305cc Moderate",
  },
  {
    id: "imp-sebbin-335-hp",
    brand: "Sebbin",
    model: "Purity Round",
    profile: "High",
    volumeCc: 335,
    label: "Sebbin Purity Round 335cc High",
  },
  {
    id: "imp-natrelle-325-mf",
    brand: "Allergan",
    model: "Natrelle Inspira",
    profile: "Full",
    volumeCc: 325,
    label: "Allergan Natrelle Inspira 325cc Full",
  },
  {
    id: "imp-natrelle-365-fx",
    brand: "Allergan",
    model: "Natrelle Inspira",
    profile: "Extra Full",
    volumeCc: 365,
    label: "Allergan Natrelle Inspira 365cc Extra Full",
  },
];

export const defaultSlaRules: SlaRule[] = [
  {
    id: "sla-labs-pack",
    title: "Пакет анализов и ссылка на загрузку",
    trigger: "После депозита и подтверждения даты операции",
    timing: "За 10 дней (повтор за 4 дн., эскалация за 24 ч)",
    recipient: "Пациент → Менеджер",
    channel: "VIVI + WhatsApp",
    enabled: true,
  },
  {
    id: "sla-implants",
    title: "Выбор и заказ имплантов",
    trigger: "Операция с имплантами подтверждена",
    timing: "Выбор сразу и за 7 дн. · Заказ за 7 дн.",
    recipient: "Хирург → Менеджер",
    channel: "VIVI + Push",
    enabled: true,
  },
  {
    id: "sla-sp-card",
    title: "Surgeon’s Preference Card",
    trigger: "Подготовка операционной",
    timing: "Утверждение за 24 ч · Повтор за 2 ч до операции",
    recipient: "Хирург → Операционная сестра",
    channel: "VIVI + Email",
    enabled: true,
  },
  {
    id: "sla-discharge",
    title: "Выбор ответственного за выписку",
    trigger: "Планируемая дата выписки",
    timing: "Запрос хирургу за 2 дн. · Эскалация менеджеру за 1 дн.",
    recipient: "Хирург → Менеджер / Ассистент",
    channel: "VIVI + Push",
    enabled: true,
  },
  {
    id: "sla-protocol",
    title: "Заполнение протокола операции",
    trigger: "Завершение операции",
    timing: "48 часов (после срока — запрос разрешения хирурга)",
    recipient: "Ассистент → Хирург",
    channel: "VIVI",
    enabled: true,
  },
  {
    id: "sla-photo-control",
    title: "Фото-контроль после операции",
    trigger: "Дата проведённой операции",
    timing: "1 нед., 3 нед., 6 нед., 3 мес., 6 мес., 1 год",
    recipient: "Менеджер → Пациент",
    channel: "VIVI + WhatsApp",
    enabled: true,
  },
  {
    id: "sla-balance",
    title: "Напоминание об остатке оплаты",
    trigger: "Есть непогашенный остаток",
    timing: "За 5 дней и повторно за 24 часа до операции",
    recipient: "Менеджер → Пациент",
    channel: "VIVI + WhatsApp",
    enabled: true,
  },
];
