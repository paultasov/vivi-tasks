import {
  getMemberById,
  priorityLabels,
  roleLabels,
  stageLabels,
  statusLabels,
} from "./catalog";
import { formatDueLabel, formatHistoryDate } from "./format";
import {
  canViewTask,
  findPatient,
  maskPatientForRole,
} from "./permissions";
import type { PatientSummary, Task, TeamMember } from "./model";

function escapeCsvCell(value: string): string {
  const safe = value.replace(/\r?\n/g, " ");
  if (/[",;\n]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function getExportableTasks(
  tasks: Task[],
  patients: PatientSummary[],
  user: TeamMember,
  includeArchived = false,
): Task[] {
  return tasks.filter((task) => {
    if (!canViewTask(task, user, patients)) return false;
    if (!includeArchived && task.archived) return false;
    if (user.role === "surgeon") return true;
    return task.assigneeId === user.id;
  });
}

export function buildTasksCsv(
  tasks: Task[],
  patients: PatientSummary[],
  user: TeamMember,
): string {
  const headers = [
    "ID",
    "Задача",
    user.role === "smm" ? "Операция / Инициалы" : "Пациент",
    "Этап",
    "Статус",
    "Приоритет",
    "Тип",
    "Срок",
    "Исполнитель",
    "Архив",
  ];

  const rows = tasks.map((task) => {
    const patient = findPatient(patients, task.patientRefId);
    const masked = maskPatientForRole(patient, user.role, task.kind);
    const assignee = getMemberById(task.assigneeId);
    const patientText = masked
      ? masked.isSmmMasked
        ? [masked.displayName, masked.operationShortName, masked.publicationConsent?.condition]
            .filter(Boolean)
            .join(" · ")
        : [masked.displayName, masked.patientId, masked.operationShortName]
            .filter(Boolean)
            .join(" · ")
      : "Без пациента";

    return [
      task.id,
      task.title,
      patientText,
      stageLabels[task.stage],
      statusLabels[task.status],
      priorityLabels[task.priority],
      task.origin === "auto" ? "Автоматическая" : "Ручная",
      formatDueLabel(task),
      assignee ? assignee.name : "Общая очередь",
      task.archived ? "Да" : "Нет",
    ]
      .map(escapeCsvCell)
      .join(";");
  });

  return `\uFEFF${[headers.map(escapeCsvCell).join(";"), ...rows].join("\n")}`;
}

export function downloadCsvFile(filename: string, content: string): void {
  const blob = new Blob([content], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function buildTasksPrintHtml(
  tasks: Task[],
  patients: PatientSummary[],
  user: TeamMember,
  scopeTitle: string,
): string {
  const generatedAt = formatHistoryDate(new Date().toISOString());
  const rowsHtml = tasks
    .map((task) => {
      const patient = findPatient(patients, task.patientRefId);
      const masked = maskPatientForRole(patient, user.role, task.kind);
      const assignee = getMemberById(task.assigneeId);
      const patientCell = masked
        ? masked.isSmmMasked
          ? `${escapeHtml(masked.displayName)} · ${escapeHtml(masked.operationShortName)}`
          : `${escapeHtml(masked.displayName)}${masked.patientId ? ` (${escapeHtml(masked.patientId)})` : ""}<br/><span class="muted">${escapeHtml(masked.operationShortName)}</span>`
        : '<span class="muted">Без пациента</span>';

      return `<tr>
        <td>
          <strong>${escapeHtml(task.title)}</strong>
          <div class="meta">${task.origin === "auto" ? "Авто" : "Ручная"} · ${escapeHtml(priorityLabels[task.priority])}${task.archived ? " · Архив" : ""}</div>
        </td>
        <td>${patientCell}</td>
        <td>${escapeHtml(stageLabels[task.stage])}</td>
        <td>${escapeHtml(statusLabels[task.status])}</td>
        <td>${escapeHtml(formatDueLabel(task))}</td>
        <td>${escapeHtml(assignee ? assignee.name : "Общая очередь")}</td>
      </tr>`;
    })
    .join("");

  return `<!doctype html>
<html lang="ru">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(scopeTitle)} — VIVI MED</title>
  <style>
    @page { size: A4 landscape; margin: 14mm; }
    * { box-sizing: border-box; }
    body { font-family: Manrope, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; color: #1f1817; margin: 0; font-size: 11px; line-height: 1.45; }
    header { display: flex; justify-content: space-between; align-items: flex-end; border-bottom: 1.5px solid #1f1817; padding-bottom: 10px; margin-bottom: 14px; }
    h1 { margin: 0; font-size: 18px; letter-spacing: -0.02em; }
    .sub { color: #6e6763; font-size: 11px; margin-top: 2px; }
    .right { text-align: right; color: #6e6763; font-size: 10px; }
    table { width: 100%; border-collapse: collapse; }
    th { text-align: left; font-size: 10px; text-transform: uppercase; letter-spacing: 0.04em; color: #6e6763; border-bottom: 1px solid #d5cec8; padding: 7px 8px; background: #f8f5f2; }
    td { padding: 8px; border-bottom: 1px solid #ebe5df; vertical-align: top; }
    .meta, .muted { color: #6e6763; font-size: 10px; margin-top: 2px; }
    tr { page-break-inside: avoid; }
  </style>
</head>
<body>
  <header>
    <div>
      <h1>VIVI MED · ${escapeHtml(scopeTitle)}</h1>
      <div class="sub">${escapeHtml(user.name)} (${escapeHtml(roleLabels[user.role])}) · Задач в выгрузке: ${tasks.length}</div>
    </div>
    <div class="right">Сформировано: ${escapeHtml(generatedAt)}</div>
  </header>
  <table>
    <thead>
      <tr>
        <th style="width:30%">Задача</th>
        <th style="width:22%">${user.role === "smm" ? "Операция" : "Пациент"}</th>
        <th style="width:14%">Этап</th>
        <th style="width:11%">Статус</th>
        <th style="width:11%">Срок</th>
        <th style="width:12%">Исполнитель</th>
      </tr>
    </thead>
    <tbody>
      ${rowsHtml || '<tr><td colspan="6" class="muted">Нет задач для выгрузки</td></tr>'}
    </tbody>
  </table>
</body>
</html>`;
}

export function printHtmlAsPdf(html: string): void {
  const iframe = document.createElement("iframe");
  iframe.style.position = "fixed";
  iframe.style.right = "0";
  iframe.style.bottom = "0";
  iframe.style.width = "0";
  iframe.style.height = "0";
  iframe.style.border = "0";
  document.body.appendChild(iframe);

  const doc = iframe.contentDocument ?? iframe.contentWindow?.document;
  if (!doc) {
    document.body.removeChild(iframe);
    return;
  }

  doc.open();
  doc.write(html);
  doc.close();

  window.setTimeout(() => {
    try {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
    } finally {
      window.setTimeout(() => {
        if (iframe.parentNode) document.body.removeChild(iframe);
      }, 1500);
    }
  }, 200);
}
