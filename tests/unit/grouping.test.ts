import { describe, expect, it } from "vitest";
import {
  buildTasksCsv,
  cloneInitialTasks,
  DEMO_NOW,
  getDueBucket,
  getExportableTasks,
  groupTasks,
  initialPatients,
  matchesSlice,
  sortTasks,
  teamMembers,
  type Task,
} from "../../src/entities/task";

const getUser = (id: string) =>
  teamMembers.find((member) => member.id === id)!;

describe("Grouping and sorting", () => {
  const tasks = cloneInitialTasks();
  const manager = getUser("u-mgr-1");
  const smm = getUser("u-smm-1");

  it("places tasks in accurate due buckets relative to DEMO_NOW", () => {
    const makeTask = (dueAt: string | null): Task => ({
      ...tasks[0],
      status: "todo",
      dueAt,
    });
    expect(getDueBucket(makeTask("2026-12-23T09:00:00+03:00"), DEMO_NOW)).toBe(
      "overdue",
    );
    expect(getDueBucket(makeTask("2026-12-23T15:00:00+03:00"), DEMO_NOW)).toBe(
      "today",
    );
    expect(getDueBucket(makeTask("2026-12-24T10:00:00+03:00"), DEMO_NOW)).toBe(
      "tomorrow",
    );
    expect(getDueBucket(makeTask("2026-12-27T12:00:00+03:00"), DEMO_NOW)).toBe(
      "this_week",
    );
    expect(getDueBucket(makeTask("2027-01-10T12:00:00+03:00"), DEMO_NOW)).toBe(
      "later",
    );
    expect(getDueBucket(makeTask(null), DEMO_NOW)).toBe("no_due");
  });

  it("sorts critical tasks above high and normal within the same group", () => {
    const sample = [
      { ...tasks[0], id: "n", priority: "normal" as const, dueAt: "2026-12-23T12:00:00+03:00" },
      { ...tasks[0], id: "h", priority: "high" as const, dueAt: "2026-12-23T15:00:00+03:00" },
      { ...tasks[0], id: "c", priority: "critical" as const, dueAt: "2026-12-23T18:00:00+03:00" },
    ];
    expect(sortTasks(sample).map((item) => item.id)).toEqual(["c", "h", "n"]);
  });

  it("groups by patient for manager and by operation without PII for SMM", () => {
    const smmTasks = tasks.filter((t) => t.targetRole === "smm");
    const smmGroups = groupTasks(smmTasks, "patient", smm, initialPatients);
    const labels = smmGroups.map((g) => g.label).join(" ");
    expect(labels).not.toContain("Смирнова");
    expect(labels).not.toContain("PT-001245");
    expect(labels).toContain("Подтяжка с имплантами · Е. С.");

    const mgrGroups = groupTasks(
      tasks.filter((t) => t.targetRole === "manager"),
      "stage",
      manager,
      initialPatients,
    );
    expect(mgrGroups.length).toBeGreaterThanOrEqual(4);
  });

  it("supports custom sorting by title and due date in both directions", () => {
    const sample = [
      { ...tasks[0], id: "b", title: "Якорь", dueAt: "2026-12-25T10:00:00+03:00" },
      { ...tasks[0], id: "a", title: "Анализы", dueAt: "2026-12-23T12:00:00+03:00" },
    ];
    expect(
      sortTasks(sample, { field: "title", dir: "asc" }, manager, initialPatients).map(
        (t) => t.id,
      ),
    ).toEqual(["a", "b"]);
    expect(
      sortTasks(sample, { field: "title", dir: "desc" }, manager, initialPatients).map(
        (t) => t.id,
      ),
    ).toEqual(["b", "a"]);
    expect(
      sortTasks(sample, { field: "due", dir: "desc" }, manager, initialPatients).map(
        (t) => t.id,
      ),
    ).toEqual(["b", "a"]);
  });

  it("scopes archive slice and CSV export strictly by role privacy", () => {
    const surgeon = getUser("u-surgeon");
    const archivedMgr: Task = {
      ...tasks.find((t) => t.assigneeId === manager.id)!,
      status: "done",
      archived: true,
    };
    const archivedSmm: Task = {
      ...tasks.find((t) => t.assigneeId === smm.id)!,
      status: "done",
      archived: true,
    };

    expect(matchesSlice(archivedMgr, "archive", manager)).toBe(true);
    expect(matchesSlice(archivedSmm, "archive", manager)).toBe(false);
    expect(matchesSlice(archivedMgr, "archive", surgeon)).toBe(true);
    expect(matchesSlice(archivedSmm, "archive", surgeon)).toBe(true);

    const smmExport = getExportableTasks(tasks, initialPatients, smm);
    const smmCsv = buildTasksCsv(smmExport, initialPatients, smm);
    expect(smmCsv).not.toContain("Смирнова");
    expect(smmCsv).not.toContain("PT-001245");

    const surgeonExport = getExportableTasks(tasks, initialPatients, surgeon);
    expect(surgeonExport.length).toBeGreaterThan(smmExport.length);
  });
});
