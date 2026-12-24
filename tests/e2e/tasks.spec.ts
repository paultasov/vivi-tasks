import { expect, test } from "@playwright/test";

test.describe("VIVI MED Tasks prototype", () => {
  test("renders sidebar with only Задачи active and 6 sibling items disabled", async ({
    page,
  }) => {
    await page.goto("/");
    const navButtons = page.locator("#main-navigation button");
    await expect(navButtons).toHaveCount(7);

    const active = page.locator('#main-navigation button[aria-current="page"]');
    await expect(active).toHaveCount(1);
    await expect(active).toHaveAttribute("aria-label", "Задачи");

    const disabled = page.locator("#main-navigation button:disabled");
    await expect(disabled).toHaveCount(6);
  });

  test("switches all 5 roles, closes open drawer, and enforces SMM and Assistant privacy", async ({
    page,
  }) => {
    await page.goto("/");

    await page.locator('[data-task-id="t-mgr-01"] .task-title-btn').click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toBeHidden();

    await page.getByRole("button", { name: /Ассистент.*Анна Кузнецова/i }).click();
    await expect(page.locator(".tasks-board")).not.toContainText("₽");
    await expect(page.locator(".tasks-board")).not.toContainText("AED");

    await page.locator('[data-task-id="t-ast-01"] .task-title-btn').click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await expect(page.getByRole("dialog")).not.toContainText("Стоимость");
    await expect(page.getByRole("dialog")).not.toContainText("Приватная заметка");
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toBeHidden();

    await page.getByRole("button", { name: /SMM.*Елена/i }).click();
    await expect(page.locator(".tasks-board")).not.toContainText("Елена Смирнова");
    await expect(page.locator(".tasks-board")).not.toContainText("PT-001245");
    await expect(page.getByRole("button", { name: "По операциям" })).toBeVisible();

    await page.getByRole("button", { name: /Хирург.*Николай Григоряк/i }).click();
    await expect(page.getByRole("tab", { name: /Требуют решения/i })).toBeVisible();
    await expect(page.getByRole("tab", { name: /Архив/i })).toBeVisible();
  });

  test("switches grouping, applies search and resets filters", async ({
    page,
  }) => {
    await page.goto("/");
    await page.getByRole("button", { name: "По этапам" }).click();
    await expect(page.locator(".task-group-title", { hasText: "Анализы" })).toBeVisible();

    await page.getByRole("button", { name: "По пациентам" }).click();
    await expect(
      page.locator(".task-group-title", { hasText: "Елена Смирнова" }),
    ).toBeVisible();

    const search = page.getByRole("searchbox");
    await search.fill("Mentor");
    await expect(page.locator(".task-row")).toHaveCount(1);

    await page.getByRole("button", { name: "Сбросить фильтры" }).click();
    await expect(page.locator(".task-row").first()).toBeVisible();

    await page.getByRole("button", { name: "Таблица" }).click();
    await expect(page.locator(".tasks-table")).toBeVisible();

    await page.getByRole("button", { name: "Канбан" }).click();
    await expect(page.locator(".tasks-kanban")).toBeVisible();

    await page.getByRole("button", { name: "Список" }).click();
    await expect(page.locator(".task-row").first()).toBeVisible();
  });

  test("creates a manual task with disabled-by-default validation", async ({
    page,
  }) => {
    await page.goto("/");
    await page.getByRole("button", { name: "Создать задачу" }).click();
    const dialog = page.getByRole("dialog", { name: "Новая задача" });
    await expect(dialog).toBeVisible();

    const submit = dialog.getByRole("button", { name: "Создать задачу" });
    await expect(submit).toBeDisabled();

    await dialog.getByLabel(/Название задачи/i).fill("Заказать стерильные повязки");
    await expect(submit).toBeEnabled();
    await submit.click();

    await expect(dialog).toBeHidden();
    await expect(page.locator(".tasks-board")).toContainText(
      "Заказать стерильные повязки",
    );
  });

  test("reschedules with mandatory comment and runs cross-role discharge cascade", async ({
    page,
  }) => {
    await page.goto("/");
    await page.locator('[data-task-id="t-mgr-08"] .task-title-btn').click();
    const drawer = page.getByRole("dialog");
    await drawer.getByRole("button", { name: "Перенести срок" }).click();

    const saveBtn = drawer.getByRole("button", { name: "Сохранить перенос" });
    await expect(saveBtn).toBeDisabled();
    await drawer.getByLabel(/Причина переноса/i).fill("Согласовали с поставщиком");
    await expect(saveBtn).toBeEnabled();
    await saveBtn.click();
    await expect(drawer.locator(".history-timeline")).toContainText(
      "Согласовали с поставщиком",
    );

    await page.keyboard.press("Escape");
    await expect(drawer).toBeHidden();

    await page.getByRole("button", { name: /Хирург.*Николай Григоряк/i }).click();
    const dischargeRow = page.locator('[data-task-id="t-sur-05"]');
    await dischargeRow
      .getByRole("button", { name: "Ассистент (Анна Кузнецова)" })
      .click();

    await page.getByRole("button", { name: /Менеджер.*Мария/i }).click();
    await expect(page.locator('[data-task-id="t-mgr-05"]')).toHaveCount(0);

    await page.getByRole("button", { name: /Ассистент.*Анна Кузнецова/i }).click();
    await expect(page.locator(".tasks-board")).toContainText(
      "Провести выписку пациента",
    );
  });

  test("has no horizontal overflow and supports review comments panel", async ({
    page,
  }) => {
    await page.goto("/");
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    expect(overflow).toBeLessThanOrEqual(2);

    await page.getByRole("button", { name: "Комментарии к макету" }).click();
    await expect(page.locator("#review-panel")).toBeVisible();
    await page.getByRole("button", { name: "Закрыть комментарии" }).click();
    await expect(page.locator("#review-panel")).toBeHidden();
  });
});
