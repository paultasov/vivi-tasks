import { useState } from "react";
import {
  clinics,
  fromLocalDateTimeInputValue,
  getCreatableAssignees,
  getVisiblePatientsForCreation,
  priorityLabels,
  stageLabels,
  stageOrder,
  taskDefinitions,
  toLocalDateTimeInputValue,
  type ClinicName,
  type CreateTaskInput,
  type PatientSummary,
  type TaskPriority,
  type TaskStage,
  type TeamMember,
} from "../../entities/task";
import { Drawer, InfoTooltip, Select, type SelectOption } from "../../shared/ui";

interface Props {
  user: TeamMember;
  patients: PatientSummary[];
  onClose: () => void;
  onCreate: (input: CreateTaskInput) => void;
}

export function CreateTaskDrawer({
  user,
  patients,
  onClose,
  onCreate,
}: Props) {
  const isSmm = user.role === "smm";
  const { allowQueue, members } = getCreatableAssignees(user);
  const visiblePatients = getVisiblePatientsForCreation(patients, user);

  const [title, setTitle] = useState("");
  const [linkMode, setLinkMode] = useState<"none" | "patient">("none");
  const [patientRefId, setPatientRefId] = useState(
    visiblePatients[0]?.id ?? "",
  );
  const [clinicOverride, setClinicOverride] = useState<ClinicName | "">(
    isSmm ? "" : "Olympus Clinic",
  );
  const [stage, setStage] = useState<TaskStage>(
    isSmm ? "content_media" : "general",
  );
  const [assigneeValue, setAssigneeValue] = useState<string>(user.id);
  const [dueMode, setDueMode] = useState<"scheduled" | "none">("scheduled");
  const [dueInput, setDueInput] = useState(
    toLocalDateTimeInputValue("2026-12-23T17:00:00+03:00"),
  );
  const [priority, setPriority] = useState<TaskPriority>("normal");
  const [description, setDescription] = useState("");

  const canSubmit =
    title.trim().length > 0 &&
    (linkMode === "none" || Boolean(patientRefId)) &&
    (dueMode === "none" || Boolean(fromLocalDateTimeInputValue(dueInput)));

  const assigneeOptions: SelectOption[] = [
    ...(allowQueue ? [{ value: "__queue__", label: "Общая очередь" }] : []),
    ...members.map((member) => ({
      value: member.id,
      label: member.id === user.id ? `${member.name} (я)` : member.name,
    })),
  ];

  const patientOptions: SelectOption[] = visiblePatients.map((patient) => ({
    value: patient.id,
    label: isSmm
      ? `${patient.operationShortName} · ${patient.displayName}`
      : patient.patientId
        ? `${patient.displayName} · ${patient.patientId}`
        : `${patient.displayName} (лид)`,
  }));

  const stageOptions: SelectOption[] = (
    isSmm ? (["content_media", "general"] as TaskStage[]) : stageOrder
  ).map((item) => ({ value: item, label: stageLabels[item] }));

  const priorityOptions: SelectOption[] = (
    ["normal", "high", "critical"] as TaskPriority[]
  ).map((item) => ({ value: item, label: priorityLabels[item] }));

  const clinicOptions: SelectOption[] = [
    { value: "", label: "Не указана" },
    ...clinics.map((clinic) => ({
      value: clinic.name,
      label: `${clinic.name} (${clinic.city})`,
    })),
  ];

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!canSubmit) return;
    const isQueue = assigneeValue === "__queue__";
    const selectedMember = isQueue
      ? null
      : members.find((member) => member.id === assigneeValue) ?? user;
    const targetRole = isQueue
      ? user.role === "surgeon"
        ? "manager"
        : user.role
      : selectedMember!.role;
    const dueAt =
      dueMode === "none" ? null : fromLocalDateTimeInputValue(dueInput);

    onCreate({
      title: title.trim(),
      description: description.trim(),
      stage,
      targetRole,
      assigneeId: isQueue ? null : selectedMember!.id,
      patientRefId: linkMode === "patient" ? patientRefId : null,
      clinicOverride:
        linkMode === "none" && !isSmm && clinicOverride
          ? clinicOverride
          : undefined,
      dueAt,
      priority,
    });
    onClose();
  };

  return (
    <Drawer
      title="Новая задача"
      subtitle="Ручная задача с контролем срока и истории"
      onClose={onClose}
      anchorId="drawer:create-task"
    >
      <form className="create-task-form" onSubmit={handleSubmit}>
        <label className="field-label">
          Название задачи *
          <input
            type="text"
            required
            autoFocus
            placeholder="Например: Уточнить поставку компрессионного белья"
            value={title}
            onChange={(event) => setTitle(event.target.value)}
          />
        </label>

        <div className="field-group">
          <span className="heading-inline-info field-label-inline">
            Привязка
            <InfoTooltip
              label="Привязка задачи"
              text={taskDefinitions.createLinkHelp}
            />
          </span>
          <div className="segmented-control compact" role="group" aria-label="Тип привязки">
            <button
              type="button"
              aria-pressed={linkMode === "none"}
              className={linkMode === "none" ? "active" : ""}
              onClick={() => setLinkMode("none")}
            >
              Без привязки к пациенту
            </button>
            <button
              type="button"
              aria-pressed={linkMode === "patient"}
              className={linkMode === "patient" ? "active" : ""}
              disabled={visiblePatients.length === 0}
              onClick={() => setLinkMode("patient")}
            >
              {isSmm ? "Операция с согласием" : "Пациент"}
            </button>
          </div>
        </div>

        {linkMode === "patient" && patientOptions.length > 0 && (
          <div className="field-group">
            <span className="field-label-text">
              {isSmm ? "Операция" : "Пациент"}
            </span>
            <Select
              label={isSmm ? "Операция" : "Пациент"}
              value={patientRefId}
              onValueChange={setPatientRefId}
              options={patientOptions}
            />
          </div>
        )}

        {linkMode === "none" && !isSmm && (
          <div className="field-group">
            <span className="field-label-text">Клиника</span>
            <Select
              label="Клиника"
              value={clinicOverride}
              onValueChange={(value) =>
                setClinicOverride(value as ClinicName | "")
              }
              options={clinicOptions}
            />
          </div>
        )}

        <div className="form-two-col">
          <div className="field-group">
            <span className="field-label-text">Этап</span>
            <Select
              label="Этап"
              value={stage}
              onValueChange={(value) => setStage(value as TaskStage)}
              options={stageOptions}
            />
          </div>
          <div className="field-group">
            <span className="field-label-text">Приоритет</span>
            <Select
              label="Приоритет"
              value={priority}
              onValueChange={(value) => setPriority(value as TaskPriority)}
              options={priorityOptions}
            />
          </div>
        </div>

        <div className="field-group">
          <span className="heading-inline-info field-label-inline">
            Исполнитель
            <InfoTooltip
              label="Исполнитель задачи"
              text={taskDefinitions.createAssigneeHelp}
            />
          </span>
          <Select
            label="Исполнитель"
            value={assigneeValue}
            onValueChange={setAssigneeValue}
            options={assigneeOptions}
          />
        </div>

        <div className="field-group">
          <span className="field-label-text">Срок выполнения</span>
          <div className="preset-row">
            <button
              type="button"
              className={dueMode === "scheduled" ? "active-chip" : ""}
              onClick={() => {
                setDueMode("scheduled");
                setDueInput(
                  toLocalDateTimeInputValue("2026-12-23T17:00:00+03:00"),
                );
              }}
            >
              Сегодня 17:00
            </button>
            <button
              type="button"
              onClick={() => {
                setDueMode("scheduled");
                setDueInput(
                  toLocalDateTimeInputValue("2026-12-24T10:00:00+03:00"),
                );
              }}
            >
              Завтра 10:00
            </button>
            <button
              type="button"
              className={dueMode === "none" ? "active-chip" : ""}
              onClick={() => setDueMode("none")}
            >
              Без срока
            </button>
          </div>
          {dueMode === "scheduled" && (
            <input
              type="datetime-local"
              aria-label="Дата и время срока"
              value={dueInput}
              onChange={(event) => setDueInput(event.target.value)}
            />
          )}
        </div>

        <label className="field-label">
          Описание / комментарий
          <textarea
            placeholder="Подробности задачи..."
            value={description}
            onChange={(event) => setDescription(event.target.value)}
          />
        </label>

        <div className="drawer-footer-actions">
          <button type="submit" className="primary" disabled={!canSubmit}>
            Создать задачу
          </button>
          <button type="button" className="secondary" onClick={onClose}>
            Отмена
          </button>
        </div>
      </form>
    </Drawer>
  );
}
