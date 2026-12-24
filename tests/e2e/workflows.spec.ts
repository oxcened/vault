import { test, expect } from "@playwright/test";
import { PrismaClient } from "@prisma/client";
import { readFile } from "node:fs/promises";

const url = process.env.TEST_DATABASE_URL;
if (
  !url ||
  new URL(url).hostname !== "127.0.0.1" ||
  new URL(url).pathname !== "/vault_test"
)
  throw new Error("Browser tests require the isolated vault_test database");
const db = new PrismaClient({ datasources: { db: { url } } });
const token = "browser-test-session-token";

test.beforeAll(async () => {
  const user = await db.user.upsert({
    where: { email: "browser-test@example.invalid" },
    update: {},
    create: { name: "Browser Test", email: "browser-test@example.invalid" },
  });
  await db.session.upsert({
    where: { sessionToken: token },
    update: { userId: user.id, expires: new Date("2099-01-01") },
    create: {
      sessionToken: token,
      userId: user.id,
      expires: new Date("2099-01-01"),
    },
  });
});
test.afterAll(async () => {
  await db.$disconnect();
});
test.beforeEach(async ({ context, page }) => {
  await context.addCookies([
    {
      name: "authjs.session-token",
      value: token,
      url: "http://127.0.0.1:3449",
    },
  ]);
  await page.addInitScript(() =>
    sessionStorage.setItem("vaultEntryGateSeen", "1"),
  );
});

test("creates a transaction through the dashboard", async ({ page }) => {
  await page.goto("/dashboard");
  await page.getByRole("button", { name: /Open menu.*Add/i }).click();
  await page.getByRole("menuitem", { name: /Add expense/i }).click();
  const dialog = page.getByRole("dialog", { name: "Add expense" });
  await dialog.getByLabel("Amount").fill("42.50");
  await dialog.getByLabel("Description").fill("Browser test lunch");
  await dialog.getByRole("combobox", { name: "Category" }).click();
  await page.getByRole("option", { name: "Housing" }).click();
  await dialog.getByRole("button", { name: "Save", exact: true }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByText("Browser test lunch").first()).toBeVisible();
});

test("reviews and records a scheduled occurrence across screen sizes", async ({
  page,
}) => {
  const { userId } = await db.session.findUniqueOrThrow({
    where: { sessionToken: token },
  });
  const category = await db.transactionCategory.findUniqueOrThrow({
    where: { name: "Housing" },
  });
  const description = "Scheduled electricity";
  const nextDate = new Date("2024-01-31T12:00:00Z");
  const schedule = await db.recurringTransaction.create({
    data: {
      createdById: userId,
      categoryId: category.id,
      description,
      type: "EXPENSE",
      currency: "EUR",
      amount: "64.20",
      nextDate,
      frequency: "MONTHLY",
    },
  });

  await page.goto("/dashboard/transactions?view=scheduled");
  await expect(
    page.getByRole("heading", { name: "Due to record" }),
  ).toBeVisible();
  const record = page.getByRole("button", { name: `Record ${description}` });
  const review = page.getByRole("dialog", {
    name: "Record scheduled transaction",
  });
  await record.click();
  await expect(review.getByText("29 Feb 2024")).toBeVisible();
  await review.getByRole("button", { name: "Cancel" }).click();
  await expect(record).toBeFocused();

  await page.setViewportSize({ width: 320, height: 640 });
  await page
    .getByRole("button", { name: `View ${description} schedule` })
    .click();
  const detail = page.getByRole("dialog", { name: description });
  await detail.getByRole("button", { name: "More" }).click();
  await expect(
    page.getByRole("menuitem", { name: "Skip occurrence" }),
  ).toBeVisible();
  await page.keyboard.press("Escape");
  await detail.getByRole("button", { name: "Record", exact: true }).click();
  await expect(review.getByText("29 Feb 2024")).toBeVisible();
  await expect(review).toHaveCSS("bottom", "0px");
  await review.getByRole("button", { name: "Cancel" }).click();
  await expect(review).toBeHidden();

  await record.click();
  const amount = review.getByLabel("Amount");
  await amount.click();
  await amount.fill("71.25");
  await review.getByRole("button", { name: "Transaction date" }).click();
  await page.getByRole("button", { name: /January 30/ }).click();
  await expect(amount).toHaveValue("71.25");
  await review.getByRole("button", { name: "Record transaction" }).click();
  await expect(review).toBeHidden();
  await expect(page.getByText("Transaction recorded.")).toBeVisible();

  const recorded = await db.transaction.findFirstOrThrow({
    where: { createdById: userId, description },
  });
  expect(recorded.amount.toFixed(2)).toBe("71.25");
  expect(recorded.timestamp).toEqual(new Date(2024, 0, 30));
  const updated = await db.recurringTransaction.findUniqueOrThrow({
    where: { id: schedule.id },
  });
  expect(updated.amount.toFixed(2)).toBe("64.20");
  expect(updated.nextDate).toEqual(new Date("2024-02-29T12:00:00Z"));
});

test("reopens a scheduled transaction after pausing and resuming it", async ({
  page,
}) => {
  const { userId } = await db.session.findUniqueOrThrow({
    where: { sessionToken: token },
  });
  const category = await db.transactionCategory.findUniqueOrThrow({
    where: { name: "Housing" },
  });
  const description = "Scheduled rent";
  await db.recurringTransaction.create({
    data: {
      createdById: userId,
      categoryId: category.id,
      description,
      type: "EXPENSE",
      currency: "EUR",
      amount: "650",
      nextDate: new Date("2024-01-31T12:00:00Z"),
      frequency: "MONTHLY",
    },
  });

  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto("/dashboard/transactions?view=scheduled");
  const row = page.getByRole("button", {
    name: `View ${description} schedule`,
  });
  const detail = page.getByRole("dialog", { name: description });
  const more = detail.getByRole("button", { name: "More", exact: true });
  await row.click();
  await more.click();
  await page.getByRole("menuitem", { name: "Pause", exact: true }).click();
  await expect(detail).toBeHidden();
  await expect(page.getByRole("heading", { name: "Paused" })).toBeVisible();
  await row.click({ timeout: 5000 });
  await expect(detail.getByText("Paused", { exact: true })).toBeVisible();
  await expect(
    detail.getByRole("button", { name: "Edit", exact: true }),
  ).toBeVisible();

  await more.click();
  await page.getByRole("menuitem", { name: "Resume", exact: true }).click();
  await expect(detail).toBeHidden();
  await expect(page.getByRole("heading", { name: "Paused" })).toBeHidden();
  await row.click({ timeout: 5000 });
  await expect(
    detail.getByRole("button", { name: "Record", exact: true }),
  ).toBeVisible();
});

test("groups upcoming transactions by date in a timeline", async ({ page }) => {
  const { userId } = await db.session.findUniqueOrThrow({
    where: { sessionToken: token },
  });
  const category = await db.transactionCategory.findUniqueOrThrow({
    where: { name: "Housing" },
  });
  const schedule = {
    createdById: userId,
    categoryId: category.id,
    type: "EXPENSE",
    currency: "EUR",
    amount: "32",
    frequency: "MONTHLY",
  } as const;
  await db.recurringTransaction.createMany({
    data: [
      {
        ...schedule,
        description: "Internet",
        nextDate: new Date(2030, 6, 12, 12),
      },
      { ...schedule, description: "Water", nextDate: new Date(2030, 5, 7, 17) },
      { ...schedule, description: "Power", nextDate: new Date(2030, 5, 7, 9) },
      {
        ...schedule,
        description: "Paused bill",
        nextDate: new Date(2030, 5, 7, 9),
        isPaused: true,
      },
    ],
  });

  await page.clock.setFixedTime(new Date(2030, 5, 6, 12));
  await page.goto("/dashboard/transactions?view=scheduled");
  const timeline = page.getByRole("list", { name: "Upcoming dates" });
  const days = timeline.getByRole("listitem");
  await expect(days).toHaveCount(2);
  await expect(days.first().locator("time")).toHaveAttribute(
    "datetime",
    "2030-06-07",
  );
  await expect(
    days.first().getByText("Tomorrow", { exact: true }),
  ).toBeVisible();
  await expect(days.first().getByRole("button")).toHaveText([
    /Power.*Monthly/,
    /Water.*Monthly/,
  ]);
  await expect(days.last().locator("time")).toHaveAttribute(
    "datetime",
    "2030-07-12",
  );
  await expect(
    days.last().getByRole("button", { name: "View Internet schedule" }),
  ).toBeVisible();
  await expect(timeline.getByText("Paused bill", { exact: true })).toHaveCount(
    0,
  );

  await page.setViewportSize({ width: 320, height: 640 });
  await expect(timeline).toBeVisible();
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
    .toBe(320);
  await days
    .first()
    .getByRole("button", { name: "View Power schedule" })
    .click();
  await expect(page.getByRole("dialog", { name: "Power" })).toBeVisible();
});

test("keeps transaction details and actions readable on a narrow screen", async ({
  page,
}) => {
  const { userId } = await db.session.findUniqueOrThrow({
    where: { sessionToken: token },
  });
  const category = await db.transactionCategory.findUniqueOrThrow({
    where: { name: "Housing" },
  });
  const description =
    "November rent and building maintenance — Ref-VLT-20261126-004219-887103";
  await db.transaction.create({
    data: {
      createdById: userId,
      categoryId: category.id,
      description,
      type: "EXPENSE",
      currency: "EUR",
      amount: "123.00",
      timestamp: new Date("2026-11-26T17:55:00Z"),
    },
  });

  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto("/dashboard/transactions?month=2026-11");
  await page.getByRole("button", { name: `View ${description}` }).click();
  const dialog = page.getByRole("dialog", { name: description });
  const heading = dialog.getByRole("heading", { name: description });
  await expect(heading).toBeVisible();
  await expect
    .poll(() =>
      heading.evaluate((element) => element.scrollWidth <= element.clientWidth),
    )
    .toBe(true);
  await expect(dialog.getByText("-€123.00", { exact: true })).toBeVisible();
  await expect(dialog.getByText("Housing", { exact: true })).toBeVisible();
  await dialog.getByRole("button", { name: "More" }).click();
  await expect(page.getByRole("menuitem", { name: "Duplicate" })).toBeVisible();
  await page.keyboard.press("Escape");
  await dialog.getByRole("button", { name: "Edit", exact: true }).click();
  await expect(
    page.getByRole("dialog", { name: "Edit transaction" }),
  ).toBeVisible();
});

test("downloads every match using filters independent of the list", async ({
  page,
}) => {
  const { userId } = await db.session.findUniqueOrThrow({
    where: { sessionToken: token },
  });
  const otherUser = await db.user.create({
    data: { email: "export-other-user@example.invalid" },
  });
  const category = await db.transactionCategory.create({
    data: { name: "Browser export", type: "EXPENSE" },
  });
  const incomeCategory = await db.transactionCategory.create({
    data: { name: "Browser export income", type: "INCOME" },
  });
  const transferCategory = await db.transactionCategory.create({
    data: { name: "Browser export transfer", type: "TRANSFER" },
  });
  const otherExpenseCategory = await db.transactionCategory.create({
    data: { name: "Browser export other expense", type: "EXPENSE" },
  });
  const transaction = {
    createdById: userId,
    categoryId: category.id,
    type: "EXPENSE",
    status: "POSTED",
    amount: "12.345678901234567891",
    currency: "EUR",
    timestamp: new Date("2024-11-30T23:00:00Z"),
  } as const;
  await db.transaction.createMany({
    data: [
      ...Array.from({ length: 520 }, (_, index) => ({
        ...transaction,
        description: `Export match ${index}`,
      })),
      { ...transaction, description: '= "Export match, café"' },
      {
        ...transaction,
        categoryId: incomeCategory.id,
        type: "INCOME",
        description: "Export match income",
      },
      {
        ...transaction,
        categoryId: transferCategory.id,
        type: "TRANSFER",
        description: "Export match transfer",
      },
      {
        ...transaction,
        categoryId: otherExpenseCategory.id,
        description: "Export match unselected category",
      },
      {
        ...transaction,
        description: "Export match outside date range",
        timestamp: new Date("2024-12-15T23:00:00Z"),
      },
      {
        ...transaction,
        description: "Export match planned",
        status: "PLANNED",
        timestamp: new Date("2024-12-15T22:59:59.999Z"),
      },
      {
        ...transaction,
        description: "Export match other user",
        createdById: otherUser.id,
      },
      { ...transaction, description: "Different search term" },
    ],
  });

  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Emulation.setTimezoneOverride", {
    timezoneId: "Europe/Rome",
  });
  await page.clock.setFixedTime(new Date("2024-12-20T12:00:00Z"));
  await page.goto("/dashboard/transactions?month=2025-01&type=INCOME");
  await page.getByRole("button", { name: /^Filters/ }).click();
  const listFilters = page.getByRole("dialog", { name: "Transaction filters" });
  await listFilters.getByRole("combobox").click();
  await expect(
    page
      .getByRole("group", { name: "Income", exact: true })
      .getByRole("option", { name: "Browser export income, not selected" }),
  ).toBeVisible();
  await expect(
    page.getByRole("group", { name: "Expense", exact: true }),
  ).toHaveCount(0);
  await page.getByRole("option", { name: "Close", exact: true }).click();
  await listFilters.getByLabel("Date", { exact: true }).click();
  await expect(
    page.getByRole("button", { name: "January 2025", exact: true }),
  ).toBeVisible();
  await page.keyboard.press("Escape");
  await listFilters
    .getByRole("button", { name: "Cancel", exact: true })
    .click();

  await page.getByRole("button", { name: "Export CSV", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Export transactions" });
  await dialog.getByLabel("From", { exact: true }).click();
  await page
    .getByRole("dialog", { name: "Start date calendar" })
    .getByRole("button", { name: /December 1st, 2024/ })
    .click();
  await dialog.getByLabel("To", { exact: true }).click();
  await page
    .getByRole("dialog", { name: "End date calendar" })
    .getByRole("button", { name: /December 15th, 2024/ })
    .click();
  await dialog.getByLabel("Description contains").fill("export match");
  await dialog.getByRole("combobox", { name: "Types", exact: true }).click();
  await page.getByRole("option", { name: "Expense, not selected" }).click();
  await page.getByRole("option", { name: "Income, not selected" }).click();
  await page.getByRole("option", { name: "Close", exact: true }).click();
  await dialog
    .getByRole("combobox", { name: "Categories", exact: true })
    .click();
  await expect(
    page.getByRole("group", { name: "Transfer", exact: true }),
  ).toHaveCount(0);
  await page
    .getByRole("group", { name: "Expense", exact: true })
    .getByRole("option", { name: "Browser export, not selected", exact: true })
    .click();
  await page
    .getByRole("group", { name: "Income", exact: true })
    .getByRole("option", {
      name: "Browser export income, not selected",
      exact: true,
    })
    .click();
  await page.getByRole("option", { name: "Close", exact: true }).click();
  let releaseExport!: () => void;
  const exportGate = new Promise<void>((resolve) => {
    releaseExport = resolve;
  });
  const trackedExport = /\/api\/transactions\/export\?downloadId=/;
  await page.route(
    trackedExport,
    async (route) => {
      await exportGate;
      await route.continue();
    },
    { times: 1 },
  );
  const downloadEvent = page.waitForEvent("download");
  await dialog.getByRole("button", { name: "Download CSV" }).click();
  try {
    await expect(
      dialog.getByRole("button", { name: "Preparing CSV…" }),
    ).toBeDisabled();
  } finally {
    releaseExport();
  }
  const download = await downloadEvent;
  await expect(dialog).toBeHidden();

  expect(download.suggestedFilename()).toBe("transactions.csv");
  const csv = await readFile(await download.path(), "utf8");
  const rows = csv.trim().split("\r\n");
  expect(rows).toHaveLength(524);
  expect(new Set(rows).size).toBe(rows.length);
  expect(rows[0]).toBe(
    "ID,Timestamp (UTC),Description,Category,Type,Status,Amount,Currency",
  );
  expect(csv).toContain(
    `,"'= ""Export match, café""","Browser export",EXPENSE,POSTED,12.345678901234567891,"EUR"`,
  );
  expect(csv).toContain(
    '"Export match planned","Browser export",EXPENSE,PLANNED',
  );
  expect(csv).toContain('"Export match income","Browser export income",INCOME');
  expect(csv).not.toMatch(
    /outside date range|other user|Different search term|Export match transfer|unselected category/,
  );

  const categoryExport = await page.request.get("/api/transactions/export", {
    params: { categoryId: transferCategory.id },
  });
  expect(categoryExport.ok()).toBe(true);
  expect(await categoryExport.text()).toContain(
    '"Export match transfer","Browser export transfer",TRANSFER',
  );

  await page.route(
    trackedExport,
    (route) => route.fulfill({ status: 503, body: "Service unavailable" }),
    { times: 1 },
  );
  await page.getByRole("button", { name: "Export CSV", exact: true }).click();
  await dialog.getByRole("button", { name: "Download CSV" }).click();
  await expect(
    page.getByText("Could not export transactions. Try again."),
  ).toBeVisible();
  await expect(
    dialog.getByRole("button", { name: "Download CSV" }),
  ).toBeEnabled();
});

test("exports cash flow category totals for an independent date range", async ({
  page,
}) => {
  const { userId } = await db.session.findUniqueOrThrow({
    where: { sessionToken: token },
  });
  const otherUser = await db.user.create({
    data: { email: "category-export-other@example.invalid" },
  });
  const expense = await db.transactionCategory.create({
    data: { name: "Category export groceries", type: "EXPENSE" },
  });
  const income = await db.transactionCategory.create({
    data: { name: "Category export wages", type: "INCOME" },
  });
  const transfer = await db.transactionCategory.create({
    data: { name: "Category export transfer", type: "TRANSFER" },
  });
  await db.exchangeRate.create({
    data: {
      baseCurrency: "USD",
      quoteCurrency: "EUR",
      rate: 0.8,
      timestamp: new Date("2024-08-31T00:00:00Z"),
    },
  });
  const transaction = {
    createdById: userId,
    categoryId: expense.id,
    type: "EXPENSE",
    status: "POSTED",
    currency: "EUR",
    description: "Category export fixture",
    timestamp: new Date("2024-09-10T12:00:00Z"),
  } as const;
  await db.transaction.createMany({
    data: [
      {
        ...transaction,
        amount: 100,
        description: "September opening expense",
        timestamp: new Date("2024-08-31T22:00:00Z"),
      },
      { ...transaction, amount: 75, currency: "USD" },
      {
        ...transaction,
        amount: -15,
        timestamp: new Date("2024-09-15T21:59:59.999Z"),
      },
      { ...transaction, amount: 900, status: "PLANNED" },
      { ...transaction, amount: 300, createdById: otherUser.id },
      {
        ...transaction,
        amount: 40,
        description: "September 16 expense",
        timestamp: new Date("2024-09-15T22:00:00Z"),
      },
      {
        ...transaction,
        amount: 5,
        description: "October expense",
        timestamp: new Date("2024-10-05T12:00:00Z"),
      },
      { ...transaction, amount: 250, type: "INCOME", categoryId: income.id },
      { ...transaction, amount: 70, type: "TRANSFER", categoryId: transfer.id },
    ],
  });

  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Emulation.setTimezoneOverride", {
    timezoneId: "Europe/Rome",
  });
  await page.clock.setFixedTime(new Date("2024-10-20T12:00:00Z"));
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/dashboard/cash-flow");
  const byCategory = page.getByRole("region", { name: "By category" });
  await expect(byCategory.getByText("€5 total expenses")).toBeVisible();
  await byCategory.getByRole("button", { name: "Export CSV" }).click();
  const dialog = page.getByRole("dialog", { name: "Export category totals" });
  await dialog.getByLabel("From", { exact: true }).click();
  const start = page.getByRole("dialog", { name: "Start date calendar" });
  await start.getByRole("button", { name: /previous month/i }).click();
  await start.getByRole("button", { name: /September 1st, 2024/ }).click();
  await dialog.getByLabel("To", { exact: true }).click();
  await page
    .getByRole("dialog", { name: "End date calendar" })
    .getByRole("button", { name: /September 15th, 2024/ })
    .click();

  const downloadEvent = page.waitForEvent("download");
  await dialog.getByRole("button", { name: "Download CSV" }).click();
  const download = await downloadEvent;
  expect(download.suggestedFilename()).toBe("cash-flow-by-category.csv");
  expect(
    (await readFile(await download.path(), "utf8")).trim().split("\r\n"),
  ).toEqual([
    "Category,Income,Expenses,Currency",
    '"Category export wages",250,0,EUR',
    '"Category export groceries",0,145,EUR',
  ]);
  await expect(dialog).toBeHidden();

  const rangePicker = byCategory.getByRole("button", {
    name: /^Category date range:/,
  });
  const calendar = page.getByRole("dialog", {
    name: "Category date range calendar",
  });
  await rangePicker.click();
  await calendar.getByRole("button", { name: /previous month/i }).click();
  await calendar.getByRole("button", { name: /September 1st, 2024/ }).click();
  await expect(calendar.getByRole("button", { name: "Apply" })).toBeDisabled();
  await expect(byCategory.getByText("€5 total expenses")).toBeVisible();
  await calendar.getByRole("button", { name: /September 15th, 2024/ }).click();
  await calendar.getByRole("button", { name: "Apply" }).click();
  const groceries = byCategory.getByRole("link", {
    name: /Category export groceries/,
  });
  await expect(groceries.getByText("€145", { exact: true })).toBeVisible();

  await rangePicker.click();
  await calendar.getByRole("button", { name: /September 15th, 2024/ }).click();
  await calendar.getByRole("button", { name: /next month/i }).click();
  await calendar.getByRole("button", { name: /October 5th, 2024/ }).click();
  await calendar.getByRole("button", { name: "Apply" }).click();
  await expect(groceries.getByText("€30", { exact: true })).toBeVisible();
  await groceries.click();
  await expect(
    page.getByRole("button", { name: "View September 16 expense" }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "View October expense" }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "View September opening expense" }),
  ).toHaveCount(0);
});

test("creates and edits a reserve by clicking its card", async ({ page }) => {
  await page.goto("/dashboard/reserves");
  await page.getByRole("button", { name: "Add reserve" }).first().click();
  let dialog = page.getByRole("dialog", { name: "Add reserve" });
  await dialog.getByLabel("Name", { exact: true }).fill("Browser reserve");
  await dialog.getByLabel("Reserved amount").fill("125.50");
  await dialog.getByRole("button", { name: "Save", exact: true }).click();
  await expect(dialog).toBeHidden();
  await page.getByRole("button", { name: "Edit Browser reserve" }).click();
  dialog = page.getByRole("dialog", { name: "Edit reserve" });
  await dialog.getByLabel("Reserved amount").focus();
  await dialog.getByLabel("Reserved amount").fill("250.00");
  await expect(dialog.getByLabel("Reserved amount")).toHaveValue("250.00");
  await dialog.getByRole("button", { name: "Save", exact: true }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByText("250", { exact: false }).first()).toBeVisible();
});

test("persists FIRE scenario inputs after refresh", async ({ page }) => {
  await page.goto("/dashboard/fire");
  await page.getByLabel("Scenario name").fill("Browser FIRE plan");
  await page.getByLabel("Current age").fill("35");
  await page.getByLabel("Invested capital").fill("50000");
  await page.reload();
  await expect(page.getByLabel("Scenario name")).toHaveValue(
    "Browser FIRE plan",
  );
  await expect(page.getByLabel("Current age")).toHaveValue("35");
  await expect(page.getByLabel("Invested capital")).toHaveValue("50,000.00");
});

test("keeps the asset list visible while returning to the tab refreshes it", async ({
  page,
}) => {
  const { userId } = await db.session.findUniqueOrThrow({
    where: { sessionToken: token },
  });
  const category = await db.netWorthCategory.create({
    data: { name: "Browser tab refresh category", type: "ASSET" },
  });
  const now = new Date();
  const timestamp = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1),
  );
  const asset = await db.netWorthAsset.create({
    data: {
      createdById: userId,
      categoryId: category.id,
      name: "Browser tab refresh asset",
      currency: "EUR",
      quantities: { create: { timestamp, quantity: 100 } },
    },
  });

  await page.goto("/dashboard/assets");
  const row = page.getByRole("button", { name: /Browser tab refresh asset/ });
  const summary = page.getByRole("region", { name: "Assets" });
  await expect(row).toBeVisible();
  await expect(summary.getByText(/vs last month/)).toBeVisible();

  await db.netWorthAssetQuantity.update({
    where: {
      netWorthAssetId_timestamp: { netWorthAssetId: asset.id, timestamp },
    },
    data: { quantity: 200 },
  });

  let releaseRefresh!: () => void;
  const refreshGate = new Promise<void>((resolve) => {
    releaseRefresh = resolve;
  });
  const assetQuery = /\/api\/trpc\/[^?]*netWorthAsset\.getAll/;
  await page.route(assetQuery, async (route) => {
    await refreshGate;
    await route.continue();
  });

  try {
    await page.clock.setFixedTime(new Date(Date.now() + 60_000));
    const request = page.waitForRequest(assetQuery);
    await page.evaluate(() =>
      window.dispatchEvent(new Event("visibilitychange")),
    );
    await request;
    await page.evaluate(
      () =>
        new Promise<void>((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
        ),
    );
    await expect(row).toBeVisible();
    await expect(
      page.getByRole("status", { name: "Loading holdings" }),
    ).toHaveCount(0);
  } finally {
    releaseRefresh();
  }
  await expect(summary.getByText("€200", { exact: true })).toBeVisible();
});

test("shows the holding chart only after a second snapshot", async ({
  page,
}) => {
  const { userId } = await db.session.findUniqueOrThrow({
    where: { sessionToken: token },
  });
  const category = await db.netWorthCategory.create({
    data: { name: "Browser test savings", type: "ASSET" },
  });
  const now = new Date();
  const previousMonth = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1),
  );
  const asset = await db.netWorthAsset.create({
    data: {
      createdById: userId,
      categoryId: category.id,
      name: "Browser savings holding",
      currency: "EUR",
      quantities: { create: { timestamp: previousMonth, quantity: 100 } },
    },
  });

  await page.goto(`/dashboard/assets/${asset.id}`);
  const chartHeading = page.getByRole("heading", { name: "Value over time" });
  const history = page.getByRole("region", { name: "Valuation history" });
  await expect(history.getByText("Recorded", { exact: true })).toHaveCount(1);
  await expect(page.getByText("Current value", { exact: true })).toBeVisible();
  await expect(page.getByText(/^As of /)).toHaveCount(0);
  await expect(chartHeading).toHaveCount(0);

  await page.getByRole("button", { name: "Add valuation" }).click();
  const add = page.getByRole("dialog", { name: "Add monthly valuation" });
  await add.getByPlaceholder("Quantity or value").fill("200");
  await add.getByRole("button", { name: "Save" }).click();
  await expect(history.getByText("Recorded", { exact: true })).toHaveCount(2);
  await expect(chartHeading).toBeVisible();
  await expect(page.getByText("vs last month", { exact: true })).toBeVisible();
});

test("shows recorded valuations and change details on mobile", async ({
  page,
}) => {
  const { userId } = await db.session.findUniqueOrThrow({
    where: { sessionToken: token },
  });
  const category = await db.netWorthCategory.create({
    data: { name: "Browser test stock", type: "ASSET", isStock: true },
  });
  const firstMonth = new Date("2022-01-01T00:00:00Z");
  const february = new Date("2024-02-01T00:00:00Z");
  const ticker = await db.stockTicker.create({
    data: {
      ticker: "BROWSER",
      exchange: "TEST",
      name: "Browser stock",
      prices: {
        create: Array.from({ length: 27 }, (_, index) => ({
          timestamp: new Date(Date.UTC(2022, index, 1)),
          price: 10 + index,
        })).filter(
          ({ timestamp }) =>
            timestamp.toISOString() !== "2024-01-01T00:00:00.000Z",
        ),
      },
    },
  });
  const asset = await db.netWorthAsset.create({
    data: {
      createdById: userId,
      categoryId: category.id,
      tickerId: ticker.id,
      name: "Browser stock holding",
      currency: "EUR",
      quantities: {
        create: [
          { timestamp: firstMonth, quantity: 1 },
          { timestamp: february, quantity: 2 },
        ],
      },
    },
  });

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/dashboard/assets/${asset.id}`);
  const history = page.getByRole("region", { name: "Valuation history" });
  const carriedRow = history.getByRole("button", {
    name: /Mar 2024.*2 shares carried forward/,
  });
  await expect(carriedRow).toBeVisible();
  await expect(
    page.getByText("vs February 2024", { exact: true }),
  ).toBeVisible();
  await carriedRow.click();
  await expect(
    history.getByRole("heading", { name: "Change since Feb 2024" }),
  ).toBeVisible();
  await expect(
    history.getByText("Stock price", { exact: true }).first(),
  ).toBeVisible();

  await history.getByRole("button", { name: "Recorded entries" }).click();
  await expect(carriedRow).toHaveCount(0);
  await expect(
    history.getByRole("button", { name: /Jan 2022.*Recorded/ }),
  ).toBeVisible();
  await expect(
    history.getByRole("button", { name: "Manage Feb 2024 valuation" }),
  ).toBeVisible();

  await expect(
    page.getByRole("button", { name: "View Jan 2024 valuation" }),
  ).toHaveCount(0);
  const curve = page.locator(".recharts-area-curve");
  await expect(curve).toHaveAttribute("d", /^M[^M]+$/);
  const coordinates =
    (await curve.getAttribute("d"))
      ?.split(/[ML]/)
      .slice(1)
      .map((point) => point.split(",").map(Number)) ?? [];
  expect(
    coordinates.slice(1).every(([x], index) => x !== coordinates[index]?.[0]),
  ).toBe(true);
  expect(
    coordinates.slice(1).some(([, y], index) => y === coordinates[index]?.[1]),
  ).toBe(true);
  const point = page.getByRole("button", { name: "View Feb 2024 valuation" });
  const marker = point.locator("circle").last();
  const hoverMarker = page.locator(".recharts-active-dot circle");
  await expect(marker).toHaveCSS("opacity", "0");
  await point.hover();
  await expect(marker).toHaveCSS("opacity", "0");
  await expect(hoverMarker).toBeVisible();
  await expect(hoverMarker).toHaveAttribute(
    "cx",
    (await marker.getAttribute("cx")) ?? "",
  );
  await point.focus();
  await page.keyboard.press("Tab");
  await page.keyboard.press("Shift+Tab");
  await expect(point).toBeFocused();
  await expect(marker).toHaveCSS("opacity", "1");
  await point.press("Enter");
  const chartDetails = page.getByRole("region", {
    name: "Selected chart valuation",
  });
  await expect(
    chartDetails.getByRole("heading", { name: "Change since Dec 2023" }),
  ).toBeVisible();

  await page.getByRole("button", { name: "ALL", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "View Jan 2022 valuation" }),
  ).toBeVisible();
});

test("manages exchange rate history on mobile", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/dashboard/settings/exchange-rates");
  await page.getByRole("button", { name: "Add rate" }).click();
  const add = page.getByRole("dialog", { name: "Add exchange rate" });
  await add.getByLabel("Base currency").fill("CHF");
  await add.getByLabel("Quote currency").fill("EUR");
  await add.getByLabel("Rate").fill("1.045");
  await add.getByRole("button", { name: "Save" }).click();
  await expect(add).toBeHidden();

  const pair = page.getByRole("combobox", { name: "Currency pair" });
  await expect(pair).toHaveText("CHF → EUR");
  const table = page.getByRole("table", { name: "Monthly rate history" });
  await expect(table.getByText("1.045", { exact: true })).toBeVisible();
  await expect(table.getByText("Provisional", { exact: true })).toBeVisible();

  await table.getByRole("button", { name: /Actions for/ }).click();
  await page.getByRole("menuitem", { name: "Edit" }).click();
  const edit = page.getByRole("dialog", { name: "Edit exchange rate" });
  await edit.getByLabel("Rate").fill("1.055");
  await edit.getByRole("button", { name: "Save" }).click();
  await expect(table.getByText("1.055", { exact: true })).toBeVisible();

  await table.getByRole("button", { name: /Actions for/ }).click();
  await page.getByRole("menuitem", { name: "Delete" }).click();
  const confirm = page.getByRole("alertdialog", { name: /Delete.*CHF/ });
  await confirm.getByRole("button", { name: "Delete exchange rate" }).click();
  await expect(pair).not.toHaveText("CHF → EUR");
});

test("loads and updates stock price history", async ({ page }) => {
  const ticker = await db.stockTicker.create({
    data: {
      ticker: "MARKET-TEST",
      exchange: "TEST",
      name: "Market history stock",
      prices: {
        create: Array.from({ length: 26 }, (_, index) => ({
          timestamp: new Date(Date.UTC(2022, index + 1, 0)),
          price: 100 + index,
        })),
      },
    },
  });
  await page.goto("/dashboard/settings/stock-prices");
  const selector = page.getByRole("combobox", { name: "Stock ticker" });
  await selector.click();
  await page.getByRole("option", { name: /MARKET-TEST/ }).click();

  const table = page.getByRole("table", { name: "Monthly price history" });
  await expect(table.getByRole("row")).toHaveCount(26);
  await expect(table.getByRole("row", { name: /Jan 2022/ })).toHaveCount(0);
  await page.getByRole("button", { name: "Load older entries" }).click();
  await expect(
    table.getByRole("row", { name: /Jan 2022.*Closing/ }),
  ).toBeVisible();

  const row = table.getByRole("row", { name: /Jan 2022/ });
  await row.getByRole("button", { name: "Actions for Jan 2022" }).click();
  await page.getByRole("menuitem", { name: "Edit" }).click();
  const edit = page.getByRole("dialog", { name: "Edit stock price" });
  await expect(edit.getByRole("combobox")).toBeDisabled();
  await edit.getByLabel("Price").fill("101.235");
  await edit.getByRole("button", { name: "Save" }).click();
  await expect(row.getByText("101.235", { exact: true })).toBeVisible();
  await expect(row.getByText("Provisional", { exact: true })).toBeVisible();

  await page.getByRole("button", { name: "Add price" }).click();
  const add = page.getByRole("dialog", { name: "Add stock price" });
  await expect(add.getByRole("combobox")).toContainText(ticker.ticker);
  await add.getByLabel("Price").fill("134.125");
  await add.getByRole("button", { name: "Save" }).click();
  await expect(table.getByText("134.125", { exact: true })).toBeVisible();
});

test("configures and refreshes an automatic stock price", async ({ page }) => {
  const symbol = "VAULT-TEST.MI";
  const name = "Automatically priced ETF";
  const now = new Date();
  await db.netWorthCategory.create({
    data: { name: "Browser test ETFs", type: "ASSET", isStock: true },
  });
  const ticker = await db.stockTicker.create({
    data: {
      ticker: "VAULT-TEST",
      name,
      exchange: "MI",
      priceSource: "YAHOO_FINANCE",
      priceSymbol: symbol,
      quoteCurrency: "EUR",
      lastQuoteAt: now,
      priceCheckedAt: now,
      priceAttemptedAt: now,
      prices: { create: { timestamp: now, price: 42.5, isClosing: false } },
    },
  });

  await page.goto("/dashboard/settings/stock-tickers");
  const row = page.getByRole("row").filter({ hasText: name });
  await expect(row.getByText("Yahoo Finance", { exact: true })).toBeVisible();
  await row.getByRole("button", { name: "Open menu" }).click();
  await page.getByRole("menuitem", { name: "Edit" }).click();
  const edit = page.getByRole("dialog", { name: "Edit stock ticker" });
  await expect(edit.getByRole("combobox", { name: "Price source" })).toHaveText(
    "Yahoo Finance",
  );
  await expect(
    edit.getByRole("textbox", { name: "Ticker", exact: true }),
  ).toHaveValue("VAULT-TEST");
  await expect(edit.getByRole("textbox", { name: /Yahoo/ })).toHaveCount(0);
  await page.keyboard.press("Escape");

  await page.goto("/dashboard/market-data/stock-prices");
  const picker = page.getByRole("combobox", { name: "Stock ticker" });
  await picker.click();
  await page.getByRole("option", { name: /VAULT-TEST/ }).click();
  await page.getByRole("button", { name: "Refresh price" }).click();
  await expect(
    page.getByText("This price was checked in the last five minutes."),
  ).toBeVisible();

  await page.goto("/dashboard/assets");
  await page.getByRole("button", { name: "Add asset", exact: true }).click();
  const add = page.getByRole("dialog", { name: "Add asset" });
  await add.getByLabel("Name", { exact: true }).fill(name);
  await add.getByRole("combobox", { name: "Category" }).click();
  await page.getByRole("option", { name: "Browser test ETFs" }).click();
  await expect(add.getByRole("combobox", { name: "Price source" })).toHaveCount(
    0,
  );
  await add.getByRole("combobox", { name: "Stock ticker" }).click();
  await page.getByRole("option", { name: /VAULT-TEST/ }).click();
  await add.getByPlaceholder("Initial quantity/value").fill("2");
  await add.getByRole("button", { name: "Save" }).click();
  await expect(add).toBeHidden();
  await page.getByRole("button", { name: `View ${name}` }).click();
  await expect(page.locator("time[datetime]").first()).toBeVisible();
  const asset = await db.netWorthAsset.findFirstOrThrow({ where: { name } });
  expect(asset.tickerId).toBe(ticker.id);
  expect(
    await db.stockPriceHistory.count({ where: { tickerId: ticker.id } }),
  ).toBe(1);

  await page.goto("/dashboard/settings/stock-tickers");
  await row.getByRole("button", { name: "Open menu" }).click();
  await page.getByRole("menuitem", { name: "Edit" }).click();
  await edit.getByRole("combobox", { name: "Price source" }).click();
  await page.getByRole("option", { name: "Manual", exact: true }).click();
  await edit.getByRole("button", { name: "Save" }).click();
  await expect(row.getByText("Manual", { exact: true })).toBeVisible();

  await page.goto("/dashboard/settings/stock-prices");
  await picker.click();
  await page.getByRole("option", { name: /VAULT-TEST/ }).click();
  await expect(page.getByRole("button", { name: "Add price" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Refresh price" })).toHaveCount(
    0,
  );

  // A pre-pricing catalog response has no priceSource field.
  await page.addInitScript(() =>
    localStorage.removeItem("REACT_QUERY_OFFLINE_CACHE"),
  );
  await page.route("**/api/trpc/stockTicker.getAll?**", async (route) => {
    const response = await route.fetch();
    const body = await response.text();
    expect(body).toContain('"priceSource":"MANUAL"');
    await route.fulfill({
      status: response.status(),
      contentType: response.headers()["content-type"],
      body: body.replaceAll(
        '"priceSource":"MANUAL"',
        '"legacyPriceSource":"MANUAL"',
      ),
    });
  });
  const legacyCatalog = page.waitForResponse(
    (response) =>
      response.url().includes("/api/trpc/stockTicker.getAll?") && response.ok(),
  );
  await page.reload();
  await legacyCatalog;
  await expect(picker).toContainText(ticker.ticker);
  await expect(page.getByRole("button", { name: "Add price" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Refresh price" })).toHaveCount(
    0,
  );

  await page.goto("/dashboard/settings/stock-tickers");
  await expect(
    row.getByRole("cell", { name: "Manual", exact: true }),
  ).toBeVisible();
});
