import { test, expect } from "@playwright/test";
import { PrismaClient } from "@prisma/client";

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
