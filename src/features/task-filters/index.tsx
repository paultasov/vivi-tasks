import * as Popover from "@radix-ui/react-popover";
import {
  ArrowUpDown,
  Columns3,
  List,
  RotateCcw,
  SlidersHorizontal,
  Table2,
} from "lucide-react";
import {
  clinics,
  defaultTaskFilters,
  priorityLabels,
  stageLabels,
  stageOrder,
  statusLabels,
  surgicalDirections,
  taskDefinitions,
  teamMembers,
  type ClinicName,
  type KanbanGrouping,
  type TaskFilters,
  type TaskGrouping,
  type TaskOrigin,
  type TaskPriority,
  type TaskSort,
  type TaskSortDir,
  type TaskSortField,
  type TaskStage,
  type TaskStatus,
  type TaskViewMode,
  type TeamMember,
} from "../../entities/task";
import { InfoTooltip, SearchInput, Select, type SelectOption } from "../../shared/ui";

export interface KanbanColumnMeta {
  id: string;
  label: string;
  count: number;
}

interface Props {
  user: TeamMember;
  filters: TaskFilters;
  grouping: TaskGrouping;
  kanbanGrouping: KanbanGrouping;
  viewMode: TaskViewMode;
  sort: TaskSort;
  kanbanColumns?: KanbanColumnMeta[];
  hiddenKanbanCols?: string[];
  onFiltersChange: (next: TaskFilters) => void;
  onGroupingChange: (next: TaskGrouping) => void;
  onKanbanGroupingChange: (next: KanbanGrouping) => void;
  onViewModeChange: (next: TaskViewMode) => void;
  onSortChange: (next: TaskSort) => void;
  onToggleKanbanCol?: (colId: string) => void;
  onShowAllKanbanCols?: () => void;
}

export function TaskFiltersBar({
  user,
  filters,
  grouping,
  kanbanGrouping,
  viewMode,
  sort,
  kanbanColumns = [],
  hiddenKanbanCols = [],
  onFiltersChange,
  onGroupingChange,
  onKanbanGroupingChange,
  onViewModeChange,
  onSortChange,
  onToggleKanbanCol,
  onShowAllKanbanCols,
}: Props) {
  const isSmm = user.role === "smm";
  const showAssignee = user.role === "surgeon" || user.role === "manager";
  const showClinic = !isSmm;

  const hasActiveFilters =
    Boolean(filters.query.trim()) ||
    Boolean(filters.stage) ||
    Boolean(filters.status) ||
    Boolean(filters.priority) ||
    Boolean(filters.assigneeId) ||
    Boolean(filters.clinic) ||
    Boolean(filters.directionId) ||
    Boolean(filters.origin);

  const stageOptions: SelectOption[] = [
    { value: "", label: "Все этапы" },
    ...stageOrder.map((stage) => ({
      value: stage,
      label: stageLabels[stage],
    })),
  ];

  const statusOptions: SelectOption[] = [
    { value: "", label: "Все статусы" },
    ...(Object.keys(statusLabels) as TaskStatus[]).map((status) => ({
      value: status,
      label: statusLabels[status],
    })),
  ];

  const priorityOptions: SelectOption[] = [
    { value: "", label: "Любой приоритет" },
    ...(Object.keys(priorityLabels) as TaskPriority[]).map((priority) => ({
      value: priority,
      label: priorityLabels[priority],
    })),
  ];

  const assigneeOptions: SelectOption[] = [
    { value: "", label: "Все исполнители" },
    { value: "__queue__", label: "Общая очередь" },
    ...(user.role === "manager"
      ? teamMembers.filter((member) => member.role === "manager")
      : teamMembers
    ).map((member) => ({
      value: member.id,
      label: member.name,
    })),
  ];

  const clinicOptions: SelectOption[] = [
    { value: "", label: "Все клиники" },
    ...clinics.map((clinic) => ({
      value: clinic.name,
      label: `${clinic.name} (${clinic.city})`,
    })),
  ];

  const directionOptions: SelectOption[] = [
    { value: "", label: "Все направления" },
    ...surgicalDirections.map((direction) => ({
      value: direction.id,
      label: direction.name,
    })),
  ];

  const originOptions: SelectOption[] = [
    { value: "", label: "Все типы" },
    { value: "auto", label: "Автоматические" },
    { value: "manual", label: "Ручные" },
  ];

  const sortOptions: SelectOption[] = [
    { value: "default:asc", label: "Сортировка: приоритет и срок" },
    { value: "due:asc", label: "Срок: сначала ближайшие" },
    { value: "due:desc", label: "Срок: сначала поздние" },
    { value: "priority:asc", label: "Приоритет: сначала критические" },
    { value: "title:asc", label: "Название: А → Я" },
    { value: "patient:asc", label: isSmm ? "Операция: А → Я" : "Пациент: А → Я" },
    { value: "stage:asc", label: "Этап: по порядку пути" },
    { value: "createdAt:desc", label: "Сначала новые" },
  ];
  const sortKey = `${sort.field}:${sort.dir}`;
  const currentSortValue = sortOptions.some((opt) => opt.value === sortKey)
    ? sortKey
    : "default:asc";

  const groupingOptions: Array<{ id: TaskGrouping; label: string }> = [
    { id: "due", label: "По срокам" },
    { id: "patient", label: isSmm ? "По операциям" : "По пациентам" },
    { id: "stage", label: "По этапам" },
  ];

  const kanbanGroupingOptions: Array<{ id: KanbanGrouping; label: string }> = [
    { id: "status", label: "По статусам" },
    { id: "due", label: "По срокам" },
    { id: "stage", label: "По этапам" },
  ];

  const hiddenCount = kanbanColumns.filter((col) =>
    hiddenKanbanCols.includes(col.id),
  ).length;

  return (
    <section
      className="tasks-toolbar"
      data-comment-anchor="tasks-filters"
      data-comment-label="Поиск, группировка и фильтры"
    >
      <div className="tasks-toolbar-top">
        <div
          className="tasks-search-wrap"
          data-comment-anchor="tasks-search"
          data-comment-label="Поиск задач"
        >
          <SearchInput
            value={filters.query}
            onChange={(query) => onFiltersChange({ ...filters, query })}
            label={
              isSmm
                ? "Поиск по задаче, операции или комментарию"
                : "Поиск по задаче, ФИО, ID или телефону"
            }
          />
          <InfoTooltip
            label="Поиск задач"
            text={taskDefinitions.searchHelp[user.role]}
          />
        </div>
        <div className="heading-inline-info view-mode-wrap">
          <div
            className="segmented-control"
            role="group"
            aria-label="Вид отображения задач"
            data-comment-anchor="tasks-view-mode"
            data-comment-label="Вид отображения (Список / Таблица / Канбан)"
          >
            <button
              type="button"
              aria-pressed={viewMode === "list"}
              className={viewMode === "list" ? "active" : ""}
              onClick={() => onViewModeChange("list")}
            >
              <List size={14} aria-hidden="true" />
              Список
            </button>
            <button
              type="button"
              aria-pressed={viewMode === "table"}
              className={viewMode === "table" ? "active" : ""}
              onClick={() => onViewModeChange("table")}
            >
              <Table2 size={14} aria-hidden="true" />
              Таблица
            </button>
            <button
              type="button"
              aria-pressed={viewMode === "kanban"}
              className={viewMode === "kanban" ? "active" : ""}
              onClick={() => onViewModeChange("kanban")}
            >
              <Columns3 size={14} aria-hidden="true" />
              Канбан
            </button>
          </div>
          <InfoTooltip
            label="Вид отображения"
            text={taskDefinitions.viewModeHelp}
          />
        </div>
        <div className="heading-inline-info grouping-wrap">
          {viewMode === "kanban" ? (
            <div
              className="segmented-control"
              role="group"
              aria-label="Столбцы канбана"
              data-comment-anchor="tasks-grouping"
              data-comment-label="Столбцы канбана"
            >
              {kanbanGroupingOptions.map((option) => (
                <button
                  key={option.id}
                  type="button"
                  aria-pressed={kanbanGrouping === option.id}
                  className={kanbanGrouping === option.id ? "active" : ""}
                  onClick={() => onKanbanGroupingChange(option.id)}
                >
                  {option.label}
                </button>
              ))}
            </div>
          ) : (
            <div
              className="segmented-control"
              role="group"
              aria-label="Группировка задач"
              data-comment-anchor="tasks-grouping"
              data-comment-label="Группировка задач"
            >
              {groupingOptions.map((option) => (
                <button
                  key={option.id}
                  type="button"
                  aria-pressed={grouping === option.id}
                  className={grouping === option.id ? "active" : ""}
                  onClick={() => onGroupingChange(option.id)}
                >
                  {option.label}
                </button>
              ))}
            </div>
          )}
          <InfoTooltip
            label="Группировка задач"
            text={taskDefinitions.groupingHelp}
          />
          {viewMode === "kanban" && kanbanColumns.length > 0 && (
            <Popover.Root>
              <Popover.Trigger asChild>
                <button
                  type="button"
                  className={`columns-popover-trigger${hiddenCount > 0 ? " has-hidden" : ""}`}
                >
                  <SlidersHorizontal size={14} aria-hidden="true" />
                  <span>Столбцы</span>
                  {hiddenCount > 0 && (
                    <span className="columns-hidden-badge">-{hiddenCount}</span>
                  )}
                </button>
              </Popover.Trigger>
              <Popover.Portal>
                <Popover.Content
                  className="columns-popover"
                  align="end"
                  sideOffset={8}
                  collisionPadding={12}
                >
                  <div className="columns-popover-head">
                    <strong>Видимость столбцов</strong>
                    {hiddenCount > 0 && onShowAllKanbanCols && (
                      <button
                        type="button"
                        className="text-link-btn"
                        onClick={onShowAllKanbanCols}
                      >
                        Показать все
                      </button>
                    )}
                  </div>
                  <p className="muted small-copy">
                    Скрытые столбцы не удаляют статусы и задачи — их можно
                    вернуть в любой момент.
                  </p>
                  <div className="columns-popover-list">
                    {kanbanColumns.map((col) => {
                      const visible = !hiddenKanbanCols.includes(col.id);
                      const visibleCount = kanbanColumns.length - hiddenCount;
                      return (
                        <label key={col.id} className="columns-popover-item">
                          <input
                            type="checkbox"
                            checked={visible}
                            disabled={visible && visibleCount <= 1}
                            onChange={() => onToggleKanbanCol?.(col.id)}
                          />
                          <span>{col.label}</span>
                          <span className="muted small-copy">{col.count}</span>
                        </label>
                      );
                    })}
                  </div>
                </Popover.Content>
              </Popover.Portal>
            </Popover.Root>
          )}
        </div>
      </div>

      <div className="tasks-filter-row">
        <div
          className="filter-field"
          data-comment-anchor="filter:stage"
          data-comment-label="Этап"
        >
          <Select
            label="Этап"
            value={filters.stage}
            onValueChange={(value) =>
              onFiltersChange({ ...filters, stage: value as TaskStage | "" })
            }
            options={stageOptions}
          />
        </div>

        <div
          className="filter-field"
          data-comment-anchor="filter:status"
          data-comment-label="Статус"
        >
          <Select
            label="Статус"
            value={filters.status}
            onValueChange={(value) =>
              onFiltersChange({ ...filters, status: value as TaskStatus | "" })
            }
            options={statusOptions}
          />
        </div>

        <div
          className="filter-field"
          data-comment-anchor="filter:priority"
          data-comment-label="Приоритет"
        >
          <Select
            label="Приоритет"
            value={filters.priority}
            onValueChange={(value) =>
              onFiltersChange({
                ...filters,
                priority: value as TaskPriority | "",
              })
            }
            options={priorityOptions}
          />
        </div>

        {showAssignee && (
          <div
            className="filter-field"
            data-comment-anchor="filter:assignee"
            data-comment-label="Исполнитель"
          >
            <Select
              label="Исполнитель"
              value={filters.assigneeId}
              onValueChange={(assigneeId) =>
                onFiltersChange({ ...filters, assigneeId })
              }
              options={assigneeOptions}
            />
          </div>
        )}

        {showClinic && (
          <div
            className="filter-field"
            data-comment-anchor="filter:clinic"
            data-comment-label="Клиника"
          >
            <Select
              label="Клиника"
              value={filters.clinic}
              onValueChange={(value) =>
                onFiltersChange({
                  ...filters,
                  clinic: value as ClinicName | "",
                })
              }
              options={clinicOptions}
            />
          </div>
        )}

        <div
          className="filter-field"
          data-comment-anchor="filter:direction"
          data-comment-label="Направление"
        >
          <Select
            label="Направление"
            value={filters.directionId}
            onValueChange={(directionId) =>
              onFiltersChange({ ...filters, directionId })
            }
            options={directionOptions}
          />
        </div>

        <div
          className="filter-field"
          data-comment-anchor="filter:origin"
          data-comment-label="Тип"
        >
          <Select
            label="Тип"
            value={filters.origin}
            onValueChange={(value) =>
              onFiltersChange({
                ...filters,
                origin: value as TaskOrigin | "",
              })
            }
            options={originOptions}
          />
        </div>

        <div
          className="filter-field filter-field-sort"
          data-comment-anchor="filter:sort"
          data-comment-label="Сортировка задач"
        >
          <span className="sort-icon-prefix" aria-hidden="true">
            <ArrowUpDown size={14} />
          </span>
          <Select
            label="Сортировка"
            value={currentSortValue}
            onValueChange={(value) => {
              const [field, dir] = value.split(":") as [
                TaskSortField,
                TaskSortDir,
              ];
              onSortChange({ field, dir });
            }}
            options={sortOptions}
          />
          <InfoTooltip label="Сортировка" text={taskDefinitions.sortHelp} />
        </div>

        {hasActiveFilters && (
          <button
            type="button"
            className="filter-reset-btn"
            onClick={() => onFiltersChange({ ...defaultTaskFilters })}
          >
            <RotateCcw size={14} aria-hidden="true" />
            Сбросить фильтры
          </button>
        )}
      </div>
    </section>
  );
}
