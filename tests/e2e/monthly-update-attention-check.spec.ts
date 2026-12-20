import { expect, test } from "@playwright/test";
import { PrismaClient } from "@prisma/client";
import { endOfMonth, subMonths } from "date-fns";

const url = process.env.TEST_DATABASE_URL;
if (!url || new URL(url).hostname !== "127.0.0.1" || new URL(url).pathname !== "/vault_test") {
  throw new Error("Requires isolated vault_test database");
}
const db = new PrismaClient({ datasources: { db: { url } } });
const token = "monthly-update-attention-check";
test.afterAll(async () => {
  await db.$disconnect();
});
test("dashboard aggregates reviews handled in Monthly update", async ({ context, page }) => {
  page.setDefaultTimeout(7000);
  const owner = await db.user.findUniqueOrThrow({ where: { email: "balance-review-integration@example.invalid" } });
  await db.session.create({ data: { sessionToken: token, userId: owner.id, expires: new Date("2099-01-01") } });
  const ticker = await db.stockTicker.create({ data: { name: "Pending Market Value", ticker: "PMV", exchange: "TEST" } });
  await db.stockPriceHistory.create({
    data: { tickerId: ticker.id, price: 250, timestamp: endOfMonth(subMonths(new Date(), 1)), isClosing: false },
  });
  await context.addCookies([{ name: "authjs.session-token", value: token, url: "http://127.0.0.1:3449" }]);
  await page.addInitScript(() => {
    sessionStorage.setItem("vaultEntryGateSeen", "1");
    document.addEventListener("DOMContentLoaded", () => {
      const style = document.createElement("style");
      style.textContent = "nextjs-portal { pointer-events: none; visibility: hidden }";
      document.head.append(style);
    });
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/dashboard");
  const attention = page.getByRole("region", { name: "Needs attention" });
  await expect(attention.getByRole("link", { name: "Monthly update 1 balance and 1 market value to review" })).toHaveAttribute("href", "/dashboard/monthly-update");
  await page.getByRole("navigation", { name: "Primary navigation" }).getByRole("link", { name: "Net worth" }).click();
  await page.getByRole("link", { name: "1 balance to review" }).click();
  await expect(page).toHaveURL(/\/dashboard\/monthly-update#balances$/);
  const balances = page.getByRole("region", { name: "Balances", exact: true });
  await expect(balances.getByText("€4,000.00", { exact: true })).toBeVisible();
  await balances.getByRole("button", { name: "Still correct: Savings" }).click();
  await expect(balances.getByText("No balances to review.")).toBeVisible();
  await page.getByRole("navigation", { name: "Primary navigation" }).getByRole("link", { name: "Overview" }).click();
  await expect(attention.getByRole("link", { name: "Monthly update 1 market value to review" })).toBeVisible();
  await attention.getByRole("link", { name: /Monthly update/ }).click();
  await page.getByRole("button", { name: "Confirm existing value" }).click();
  await page.getByRole("button", { name: "Complete month" }).click();
  await expect(page.getByText(/closing values saved/)).toBeVisible();
  await expect(page.getByText("All closing values saved")).toBeVisible();
  await page.getByRole("navigation", { name: "Primary navigation" }).getByRole("link", { name: "Overview" }).click();
  await expect(attention.getByRole("link", { name: /Monthly update/ })).toHaveCount(0);

  const previousMonth = endOfMonth(subMonths(new Date(), 2));
  await db.exchangeRate.createMany({
    data: [
      {
        baseCurrency: "NOK",
        quoteCurrency: "JPY",
        rate: 14.5,
        timestamp: previousMonth,
      },
      {
        baseCurrency: "SEK",
        quoteCurrency: "JPY",
        rate: 15.5,
        timestamp: previousMonth,
      },
    ],
  });
  await page.addInitScript(() =>
    localStorage.removeItem("REACT_QUERY_OFFLINE_CACHE"),
  );
  await page.goto("/dashboard/monthly-update");
  const market = page.getByRole("region", { name: "Market data" });
  const rates = market.getByRole("region", { name: "Exchange rates" });
  await rates
    .getByRole("button", { name: "Use previous month value for NOK → JPY" })
    .click();
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
    .toBe(390);
  await market.getByRole("button", { name: "Save confirmed values" }).click();
  await expect
    .poll(() =>
      db.exchangeRate.count({
        where: { baseCurrency: "NOK", quoteCurrency: "JPY" },
      }),
    )
    .toBe(2);
  await expect(
    market.getByRole("button", { name: "Save confirmed values" }),
  ).toBeDisabled();
  await expect(
    rates.getByRole("textbox", { name: "Closing value for NOK → JPY" }),
  ).toHaveValue("14.50");
  await expect(
    rates.getByRole("textbox", { name: "Closing value for SEK → JPY" }),
  ).toBeEmpty();
  await rates.getByRole("button", { name: "Use all previous" }).click();
  await market.getByRole("button", { name: "Complete month" }).click();
  await expect(market.getByText("All closing values saved")).toBeVisible();
});
