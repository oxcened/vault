import { expect, test } from "@playwright/test";
import { PrismaClient } from "@prisma/client";

const url = process.env.TEST_DATABASE_URL;
if (!url || new URL(url).hostname !== "127.0.0.1" || new URL(url).pathname !== "/vault_test") {
  throw new Error("Requires isolated vault_test database");
}
const db = new PrismaClient({ datasources: { db: { url } } });
test.afterAll(async () => { await db.$disconnect(); });

test("net worth goal persists and shows progress and estimated months", async ({ context, page }) => {
  page.setDefaultTimeout(7500);
  const owner = await db.user.create({ data: { email: "goal-check@example.invalid" } });
  const now = new Date();
  for (const [index, netValue] of [300000, 350000, 400000].entries()) {
    await db.netWorth.create({ data: {
      createdById: owner.id, totalAssets: netValue, totalDebts: 0, netValue,
      timestamp: new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 3 + index, 1)),
    } });
  }
  const token = "net-worth-goal-check";
  await db.session.create({ data: { sessionToken: token, userId: owner.id, expires: new Date("2099-01-01") } });
  await context.addCookies([{ name: "authjs.session-token", value: token, url: "http://127.0.0.1:3449" }]);
  await page.addInitScript(() => {
    sessionStorage.setItem("vaultEntryGateSeen", "1");
    document.addEventListener("DOMContentLoaded", () => {
      const style = document.createElement("style");
      style.textContent = "nextjs-portal { visibility: hidden }";
      document.head.append(style);
    });
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/dashboard/net-worth");
  await page.getByRole("button", { name: "Set goal" }).click();
  await page.getByLabel("Goal name").fill("Half a million");
  await page.getByLabel("Target amount").fill("500000");
  await page.getByRole("button", { name: "Save goal" }).click();
  const goal = page.getByRole("region", { name: "Half a million" });
  await expect(goal.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "80");
  await expect(goal.getByText("Projected month", { exact: true })).toBeVisible();
  await expect(goal.getByText("1", { exact: true })).toBeVisible();
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
  await goal.screenshot({path: "/tmp/vault-net-worth-goal-mobile.png"});
  await page.reload();
  await expect(goal.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "80");
  await goal.getByRole("button", { name: "Edit goal" }).click();
  await page.getByLabel("Target amount").fill("390000");
  await page.getByRole("button", { name: "Save goal" }).click();
  await expect(goal.getByText("Goal reached", { exact: true })).toBeVisible();
  await expect(goal.getByText("Projected month", { exact: true })).toHaveCount(0);
});
