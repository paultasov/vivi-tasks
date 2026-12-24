import { describe, expect, it } from "vitest";
import {
  applyCommentCommand,
  emptyCommentStore,
  exportComments,
  parseCommentFile,
  replaceComments,
} from "../../src/entities/comment";

const sampleAnchor = {
  projectId: "vivi-tasks",
  versionId: "phase-2",
  screenId: "tasks",
  elementId: "tasks-header",
  containerId: null,
  label: "Шапка раздела Задачи",
  x: 0.5,
  y: 0.5,
  context: {
    screenId: "tasks",
    values: { userId: "u-mgr-1", slice: "my" },
    scopes: {},
  },
};

describe("vivi-comments/v2 for vivi-tasks", () => {
  it("exports, parses, and replaces comments cleanly", () => {
    let store = emptyCommentStore();
    store = applyCommentCommand(store, {
      type: "create",
      id: "c-1",
      at: "2026-12-23T11:05:00.000Z",
      anchor: sampleAnchor,
      text: "Проверить кнопку создания задачи",
    });
    const json = exportComments(store, "2026-12-23T11:10:00.000Z");
    const parsed = parseCommentFile(json);
    expect(parsed.projectId).toBe("vivi-tasks");
    expect(parsed.comments).toHaveLength(1);
    const replaced = replaceComments(parsed.comments);
    expect(replaced.comments[0].text).toBe("Проверить кнопку создания задачи");
  });

  it("rejects files from another project", () => {
    const foreign = JSON.stringify({
      format: "vivi-comments",
      version: 2,
      projectId: "vivi-analytics",
      exportedAt: "2026-12-23T11:10:00.000Z",
      comments: [],
    });
    expect(() => parseCommentFile(foreign)).toThrow(/другому проекту/);
  });
});
