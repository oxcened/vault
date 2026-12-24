import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { PrismaClient } from "@prisma/client";

vi.mock("server-only", () => ({}));
vi.mock("~/server/db", () => ({ db: {} }));
vi.mock("~/server/auth", () => ({ auth: vi.fn() }));
vi.mock("~/server/eventBus", () => ({ appEmitter: { emit: vi.fn() } }));
import { transactionRouter } from "~/server/api/routers/transaction";
import { netWorthAssetRouter } from "~/server/api/routers/netWorthAsset";
import { netWorthDebtRouter } from "~/server/api/routers/netWorthDebt";
import { envelopeRouter } from "~/server/api/routers/envelope";
import { recurringTransactionRouter } from "~/server/api/routers/recurringTransaction";
import { monthEndRouter } from "~/server/api/routers/monthEnd";
import { stockPriceRouter } from "~/server/api/routers/stockPrice";
import { exchangeRateRouter } from "~/server/api/routers/exchangeRate";
import { toMonthTimestampEnd } from "~/utils/date";

const url = process.env.TEST_DATABASE_URL;
if (
  !url ||
  new URL(url).hostname !== "127.0.0.1" ||
  new URL(url).pathname !== "/vault_test"
)
  throw new Error("Integration tests require the isolated vault_test database");
const db = new PrismaClient({ datasources: { db: { url } } });
const month = new Date("2024-03-01T00:00:00Z");
const timestamp = new Date("2024-03-15T12:00:00Z");
let alice = "",
  bob = "",
  expenseCategory = "",
  incomeCategory = "",
  holdingCategory = "";
const context = (id: string) => ({
  db,
  session: { user: { id }, expires: "2099-01-01" },
  headers: new Headers(),
});
const caller = <T>(router: { createCaller: (ctx: never) => T }, id: string) =>
  router.createCaller(context(id) as never);

beforeAll(async () => {
  alice = (
    await db.user.create({
      data: { email: "alice-integration@example.invalid" },
    })
  ).id;
  bob = (
    await db.user.create({ data: { email: "bob-integration@example.invalid" } })
  ).id;
  expenseCategory = (
    await db.transactionCategory.create({
      data: { name: "Integration expense", type: "EXPENSE" },
    })
  ).id;
  incomeCategory = (
    await db.transactionCategory.create({
      data: { name: "Integration income", type: "INCOME" },
    })
  ).id;
  holdingCategory = (
    await db.netWorthCategory.create({
      data: { name: "Integration holdings", type: "BOTH" },
    })
  ).id;
});
afterAll(async () => {
  await db.$disconnect();
});

describe("database-backed financial calculations", () => {
  it("recomputes posted cash flow after edits and deletion, with FX conversion and user isolation", async () => {
    await db.exchangeRate.create({
      data: {
        baseCurrency: "USD",
        quoteCurrency: "EUR",
        rate: 0.9,
        timestamp: month,
      },
    });
    await db.transaction.create({
      data: {
        createdById: alice,
        description: "Income",
        type: "INCOME",
        categoryId: incomeCategory,
        currency: "EUR",
        amount: 1000,
        timestamp,
        status: "POSTED",
      },
    });
    const expense = await db.transaction.create({
      data: {
        createdById: alice,
        description: "Expense",
        type: "EXPENSE",
        categoryId: expenseCategory,
        currency: "USD",
        amount: 100,
        timestamp,
        status: "POSTED",
      },
    });
    await db.transaction.create({
      data: {
        createdById: alice,
        description: "Planned",
        type: "EXPENSE",
        categoryId: expenseCategory,
        currency: "EUR",
        amount: 500,
        timestamp,
        status: "PLANNED",
      },
    });
    await db.transaction.create({
      data: {
        createdById: bob,
        description: "Other user",
        type: "INCOME",
        categoryId: incomeCategory,
        currency: "EUR",
        amount: 5000,
        timestamp,
        status: "POSTED",
      },
    });
    const recompute = async () => {
      await db.$executeRaw`SELECT update_cash_flow_for_user_month(${alice}::TEXT, ${month}::TIMESTAMP, 'EUR'::TEXT)`;
      return db.cashFlow.findUniqueOrThrow({
        where: {
          timestamp_createdById: { timestamp: month, createdById: alice },
        },
      });
    };
    let summary = await recompute();
    expect(summary.income.toNumber()).toBe(1000);
    expect(summary.expenses.toNumber()).toBe(90);
    expect(summary.netFlow.toNumber()).toBe(910);
    await db.transaction.update({
      where: { id: expense.id },
      data: { amount: 200 },
    });
    summary = await recompute();
    expect(summary.netFlow.toNumber()).toBe(820);
    await db.transaction.delete({ where: { id: expense.id } });
    summary = await recompute();
    expect(summary.netFlow.toNumber()).toBe(1000);
  });
  it("recomputes net worth after asset quantity changes", async () => {
    const asset = await db.netWorthAsset.create({
      data: {
        createdById: alice,
        categoryId: holdingCategory,
        name: "Savings",
        currency: "EUR",
      },
    });
    const quantity = await db.netWorthAssetQuantity.create({
      data: { netWorthAssetId: asset.id, timestamp: month, quantity: 1000 },
    });
    const debt = await db.netWorthDebt.create({
      data: {
        createdById: alice,
        categoryId: holdingCategory,
        name: "Loan",
        currency: "EUR",
      },
    });
    await db.netWorthDebtQuantity.create({
      data: { netWorthDebtId: debt.id, timestamp: month, quantity: 300 },
    });
    const recompute = async () => {
      await db.$executeRaw`SELECT update_net_worth_for_user_month(${alice}::TEXT, ${month}::TIMESTAMP, 'EUR'::TEXT)`;
      return db.netWorth.findFirstOrThrow({
        where: {
          createdById: alice,
          timestamp: new Date("2024-03-31T00:00:00Z"),
        },
      });
    };
    expect((await recompute()).netValue.toNumber()).toBe(700);
    await db.netWorthAssetQuantity.update({
      where: { id: quantity.id },
      data: { quantity: 1500 },
    });
    expect((await recompute()).netValue.toNumber()).toBe(1200);
  });
});

describe("holdings snapshots", () => {
  it("uses the selected month's balances and holding membership for assets and debts", async () => {
    const user = await db.user.create({
      data: { email: "holdings-snapshot@example.invalid" },
    });
    const april = new Date("2024-04-01T00:00:00Z");
    const fixtures = [
      {
        name: "Archived at the next month boundary",
        createdAt: new Date("2024-02-01T00:00:00Z"),
        archivedAt: april,
        quantities: [
          { timestamp: new Date("2024-02-01T00:00:00Z"), quantity: 75 },
          { timestamp: april, quantity: 0 },
        ],
      },
      {
        name: "Archived during the selected month",
        createdAt: new Date("2024-02-01T00:00:00Z"),
        archivedAt: timestamp,
        quantities: [{ timestamp: month, quantity: 0 }],
      },
      {
        name: "Created after the selected month",
        createdAt: april,
        quantities: [{ timestamp: april, quantity: 200 }],
      },
      {
        name: "Backdated holding with a zero balance",
        createdAt: april,
        quantities: [{ timestamp: month, quantity: 0 }],
      },
      {
        name: "Created at the end of the selected month",
        createdAt: new Date("2024-03-31T23:59:59.999Z"),
        quantities: [{ timestamp: month, quantity: 25 }],
      },
    ];

    for (const { quantities, ...fixture } of fixtures) {
      const data = {
        ...fixture,
        createdById: user.id,
        categoryId: holdingCategory,
        currency: "EUR",
        quantities: { create: quantities },
      };
      await db.netWorthAsset.create({ data });
      await db.netWorthDebt.create({ data });
    }

    const assets = caller(netWorthAssetRouter, user.id);
    const debts = caller(netWorthDebtRouter, user.id);
    const [
      marchAssets,
      marchDebts,
      aprilAssets,
      aprilDebts,
      allAssets,
      allDebts,
    ] = await Promise.all([
      assets.getAll({ date: month, snapshot: true }),
      debts.getAll({ date: month, snapshot: true }),
      assets.getAll({ date: april, snapshot: true }),
      debts.getAll({ date: april, snapshot: true }),
      assets.getAll({ date: april }),
      debts.getAll({ date: april }),
    ]);
    const expectedMarch = {
      "Archived at the next month boundary": 75,
      "Backdated holding with a zero balance": 0,
      "Created at the end of the selected month": 25,
    };
    expect(
      Object.fromEntries(
        marchAssets.map((row) => [row.assetName, row.valueInTarget.toNumber()]),
      ),
    ).toEqual(expectedMarch);
    expect(
      Object.fromEntries(
        marchDebts.map((row) => [row.debtName, row.valueInTarget.toNumber()]),
      ),
    ).toEqual(expectedMarch);
    const expectedApril = [
      "Backdated holding with a zero balance",
      "Created after the selected month",
      "Created at the end of the selected month",
    ].sort();
    expect(aprilAssets.map((row) => row.assetName).sort()).toEqual(
      expectedApril,
    );
    expect(aprilDebts.map((row) => row.debtName).sort()).toEqual(expectedApril);
    expect(allAssets.filter((row) => row.assetArchivedAt)).toHaveLength(2);
    expect(allDebts.filter((row) => row.debtArchivedAt)).toHaveLength(2);
  });
});

describe("user isolation", () => {
  it("prevents reading or changing another user's transactions, holdings, reserves and schedules", async () => {
    const transaction = await db.transaction.create({
      data: {
        createdById: bob,
        description: "Private",
        type: "EXPENSE",
        categoryId: expenseCategory,
        currency: "EUR",
        amount: 10,
        timestamp,
        status: "POSTED",
      },
    });
    const asset = await db.netWorthAsset.create({
      data: {
        createdById: bob,
        categoryId: holdingCategory,
        name: "Private asset",
        currency: "EUR",
      },
    });
    const assetQuantity = await db.netWorthAssetQuantity.create({
      data: { netWorthAssetId: asset.id, timestamp: month, quantity: 5 },
    });
    const debt = await db.netWorthDebt.create({
      data: {
        createdById: bob,
        categoryId: holdingCategory,
        name: "Private debt",
        currency: "EUR",
      },
    });
    const debtQuantity = await db.netWorthDebtQuantity.create({
      data: { netWorthDebtId: debt.id, timestamp: month, quantity: 5 },
    });
    const ownAsset = await db.netWorthAsset.create({
      data: {
        createdById: alice,
        categoryId: holdingCategory,
        name: "Own asset",
        currency: "EUR",
      },
    });
    const ownDebt = await db.netWorthDebt.create({
      data: {
        createdById: alice,
        categoryId: holdingCategory,
        name: "Own debt",
        currency: "EUR",
      },
    });
    const reserve = await db.envelope.create({
      data: {
        createdById: bob,
        name: "Private reserve",
        amount: 20,
        priority: 1,
      },
    });
    const schedule = await db.recurringTransaction.create({
      data: {
        createdById: bob,
        description: "Private schedule",
        type: "EXPENSE",
        categoryId: expenseCategory,
        currency: "EUR",
        amount: 10,
        nextDate: timestamp,
        frequency: "MONTHLY",
        interval: 1,
      },
    });
    await expect(
      caller(transactionRouter, alice).delete({ id: transaction.id }),
    ).rejects.toThrow();
    await expect(
      caller(netWorthAssetRouter, alice).delete({ id: asset.id }),
    ).rejects.toThrow();
    await expect(
      caller(netWorthDebtRouter, alice).delete({ id: debt.id }),
    ).rejects.toThrow();
    await expect(
      caller(envelopeRouter, alice).delete({ id: reserve.id }),
    ).rejects.toThrow();
    await expect(
      caller(recurringTransactionRouter, alice).skip({ id: schedule.id }),
    ).rejects.toThrow();
    await expect(
      caller(netWorthAssetRouter, alice).getValueHistory({ assetId: asset.id }),
    ).rejects.toThrow();
    await expect(
      caller(netWorthDebtRouter, alice).getValueHistory({ debtId: debt.id }),
    ).rejects.toThrow();
    expect(
      await caller(netWorthAssetRouter, alice).getQuantitiesByAssetId({
        assetId: asset.id,
      }),
    ).toEqual([]);
    expect(
      await caller(netWorthDebtRouter, alice).getQuantitiesByDebtId({
        debtId: debt.id,
      }),
    ).toEqual([]);
    await expect(
      caller(netWorthAssetRouter, alice).updateQuantity({
        assetId: ownAsset.id,
        id: assetQuantity.id,
        timestamp: new Date("2024-04-01T00:00:00Z"),
        quantity: "999",
      }),
    ).rejects.toThrow();
    await expect(
      caller(netWorthDebtRouter, alice).updateQuantity({
        debtId: ownDebt.id,
        id: debtQuantity.id,
        timestamp: new Date("2024-04-01T00:00:00Z"),
        quantity: "999",
      }),
    ).rejects.toThrow();
    expect(
      await db.netWorthAssetQuantity.findUnique({
        where: { id: assetQuantity.id },
      }),
    ).not.toBeNull();
  });
});

describe("holding valuation history", () => {
  it("returns all months for the chart while keeping the list paginated", async () => {
    const quantities = Array.from({ length: 26 }, (_, index) => ({
      timestamp: new Date(Date.UTC(2022, index, 1)),
      quantity: index + 1,
    }));
    const holding = {
      createdById: alice,
      categoryId: holdingCategory,
      currency: "EUR",
      quantities: { create: quantities },
    };
    const asset = await db.netWorthAsset.create({
      data: { ...holding, name: "Savings history" },
    });
    const debt = await db.netWorthDebt.create({
      data: { ...holding, name: "Loan history" },
    });
    const assetHistory = caller(netWorthAssetRouter, alice).getValueHistory;
    const debtHistory = caller(netWorthDebtRouter, alice).getValueHistory;
    const [assetPage, assetAll, debtPage, debtAll] = await Promise.all([
      assetHistory({ assetId: asset.id }),
      assetHistory({ assetId: asset.id, limit: null }),
      debtHistory({ debtId: debt.id }),
      debtHistory({ debtId: debt.id, limit: null }),
    ]);

    for (const [page, all] of [
      [assetPage, assetAll],
      [debtPage, debtAll],
    ] as const) {
      expect(page.items).toHaveLength(25);
      expect(page.nextCursor).toBeDefined();
      expect(all.items).toHaveLength(26);
      expect(all.items.slice(0, 25)).toEqual(page.items);
      expect(all.items.at(-1)).toEqual(page.nextItem);
      expect(all.nextCursor).toBeUndefined();
    }
  });
});

describe("stock price valuations", () => {
  it("refreshes both owners' snapshots through the months a price carries forward", async () => {
    const createOwner = (name: string) =>
      db.user.create({ data: { email: `${name}-price@example.invalid` } });
    const [first, second, unrelated] = await Promise.all([
      createOwner("first"),
      createOwner("second"),
      createOwner("unrelated"),
    ]);
    const ticker = await db.stockTicker.create({
      data: { ticker: "CARRY", exchange: "TEST", name: "Carry-forward stock" },
    });
    const february = new Date("2024-02-01T00:00:00Z");
    const april = new Date("2024-04-01T00:00:00Z");
    const may = new Date("2024-05-01T00:00:00Z");
    await db.stockPriceHistory.createMany({
      data: [
        { tickerId: ticker.id, timestamp: february, price: 10 },
        { tickerId: ticker.id, timestamp: may, price: 30 },
      ],
    });
    for (const owner of [first, second, unrelated]) {
      await db.netWorthAsset.create({
        data: {
          createdById: owner.id,
          categoryId: holdingCategory,
          name: "Holding",
          currency: "EUR",
          tickerId: owner === unrelated ? null : ticker.id,
          quantities: { create: { timestamp: february, quantity: 2 } },
        },
      });
      for (const date of [february, month, april, may]) {
        await db.$executeRaw`SELECT update_net_worth_for_user_month(${owner.id}::TEXT, ${date}::TIMESTAMP, 'EUR'::TEXT)`;
      }
    }

    const snapshots = (userId: string) =>
      db.netWorth.findMany({
        where: { createdById: userId },
        orderBy: { timestamp: "asc" },
      });
    const before = await snapshots(first.id);
    const unrelatedBefore = await snapshots(unrelated.id);
    const prices = caller(stockPriceRouter, first.id);
    const created = await prices.create({
      tickerId: ticker.id,
      timestamp: month,
      price: 20,
    });

    for (const owner of [first, second]) {
      expect(
        (await snapshots(owner.id)).map(({ netValue }) => +netValue),
      ).toEqual([20, 40, 40, 60]);
    }
    const after = await snapshots(first.id);
    expect(after[0]).toEqual(before[0]);
    expect(after[3]).toEqual(before[3]);
    expect(await snapshots(unrelated.id)).toEqual(unrelatedBefore);

    await prices.update({
      id: created.id,
      tickerId: ticker.id,
      timestamp: april,
      price: 25,
    });
    expect(
      (await snapshots(second.id)).map(({ netValue }) => +netValue),
    ).toEqual([20, 20, 50, 60]);

    await prices.delete({ id: created.id });
    expect(
      (await snapshots(second.id)).map(({ netValue }) => +netValue),
    ).toEqual([20, 20, 20, 60]);
  });

  it("creates the current snapshot when the first closing price is saved", async () => {
    const owner = await db.user.create({
      data: { email: "first-closing-price@example.invalid" },
    });
    const ticker = await db.stockTicker.create({
      data: { ticker: "FIRST", exchange: "TEST", name: "First closing price" },
    });
    const [{ month: currentMonth }] = await db.$queryRaw<[{ month: Date }]>`
      SELECT date_trunc('month', CURRENT_DATE::TIMESTAMP) AS month
    `;
    await db.netWorthAsset.create({
      data: {
        createdById: owner.id,
        categoryId: holdingCategory,
        name: "New stock",
        currency: "EUR",
        tickerId: ticker.id,
        quantities: { create: { timestamp: currentMonth, quantity: 3 } },
      },
    });

    await caller(monthEndRouter, owner.id).save({
      month: currentMonth,
      stockPrices: [{ tickerId: ticker.id, value: 12 }],
      exchangeRates: [],
    });

    const snapshot = await db.netWorth.findFirstOrThrow({
      where: {
        createdById: owner.id,
        timestamp: toMonthTimestampEnd(currentMonth),
      },
    });
    expect(snapshot.netValue.toNumber()).toBe(36);
  });
});

describe("exchange rate valuations", () => {
  it("applies a first rate by month-end for net worth and by transaction date for cash flow", async () => {
    const owner = await db.user.create({
      data: { email: "exchange-rate-valuations@example.invalid" },
    });
    const july = new Date("2024-07-01T00:00:00Z");
    const august = new Date("2024-08-01T00:00:00Z");
    const september = new Date("2024-09-01T00:00:00Z");
    const holding = {
      createdById: owner.id,
      categoryId: holdingCategory,
      currency: "CHF",
    };
    await db.netWorthAsset.create({
      data: {
        ...holding,
        name: "Foreign asset",
        quantities: { create: { timestamp: july, quantity: 100 } },
      },
    });
    await db.netWorthDebt.create({
      data: {
        ...holding,
        name: "Foreign debt",
        quantities: { create: { timestamp: july, quantity: 25 } },
      },
    });
    await db.transaction.createMany({
      data: [
        new Date("2024-07-30T12:00:00Z"),
        new Date("2024-07-31T12:00:00Z"),
        august,
        new Date("2024-08-31T12:00:00Z"),
        september,
      ].map((timestamp) => ({
        createdById: owner.id,
        categoryId: expenseCategory,
        type: "EXPENSE",
        timestamp,
        description: "Foreign expense",
        currency: "CHF",
        amount: 10,
      })),
    });
    await db.exchangeRate.create({
      data: {
        baseCurrency: "CHF",
        quoteCurrency: "EUR",
        timestamp: september,
        rate: 3,
      },
    });
    for (const date of [july, august, september]) {
      await db.$executeRaw`SELECT update_net_worth_for_user_month(${owner.id}::TEXT, ${date}::TIMESTAMP, 'EUR'::TEXT)`;
      await db.$executeRaw`SELECT update_cash_flow_for_user_month(${owner.id}::TEXT, ${date}::TIMESTAMP, 'EUR'::TEXT)`;
    }

    const snapshots = async () => {
      const where = { createdById: owner.id };
      const [netWorth, cashFlow] = await Promise.all([
        db.netWorth.findMany({ where, orderBy: { timestamp: "asc" } }),
        db.cashFlow.findMany({ where, orderBy: { timestamp: "asc" } }),
      ]);
      return { netWorth, cashFlow };
    };
    const before = await snapshots();
    const rates = caller(exchangeRateRouter, owner.id);
    const pair = { baseCurrency: "CHF", quoteCurrency: "EUR" };
    const created = await rates.create({ ...pair, timestamp: july, rate: 2 });
    const after = await snapshots();
    expect(after.netWorth.map(({ netValue }) => netValue.toNumber())).toEqual([
      150, 150, 225,
    ]);
    expect(after.cashFlow.map(({ expenses }) => expenses.toNumber())).toEqual([
      30, 40, 30,
    ]);
    expect(after.netWorth[2]).toEqual(before.netWorth[2]);
    expect(after.cashFlow[2]).toEqual(before.cashFlow[2]);

    await rates.update({
      ...pair,
      id: created.id,
      timestamp: august,
      rate: 2.5,
    });
    const moved = await snapshots();
    expect(moved.netWorth.map(({ netValue }) => netValue.toNumber())).toEqual([
      75, 187.5, 225,
    ]);
    expect(moved.cashFlow.map(({ expenses }) => expenses.toNumber())).toEqual([
      20, 35, 30,
    ]);

    await rates.delete({ id: created.id });
    const deleted = await snapshots();
    expect(deleted.netWorth.map(({ netValue }) => netValue.toNumber())).toEqual(
      [75, 75, 225],
    );
    expect(deleted.cashFlow.map(({ expenses }) => expenses.toNumber())).toEqual(
      [20, 20, 30],
    );
  });
});

describe("month-end market data", () => {
  it("saves closing prices and exchange rates for the selected month", async () => {
    const ticker = await db.stockTicker.create({
      data: { ticker: "TEST", exchange: "TEST", name: "Integration stock" },
    });
    await caller(monthEndRouter, alice).save({
      month,
      stockPrices: [{ tickerId: ticker.id, value: 42 }],
      exchangeRates: [
        { baseCurrency: "GBP", quoteCurrency: "EUR", value: 1.2 },
      ],
    });
    const price = await db.stockPriceHistory.findFirstOrThrow({
      where: { tickerId: ticker.id },
    });
    const rate = await db.exchangeRate.findFirstOrThrow({
      where: { baseCurrency: "GBP", quoteCurrency: "EUR" },
    });
    expect(price.price.toNumber()).toBe(42);
    expect(price.isClosing).toBe(true);
    expect(rate.rate.toNumber()).toBe(1.2);
    expect(rate.isClosing).toBe(true);
    expect(price.timestamp.toISOString()).toBe("2024-03-31T00:00:00.000Z");
  });
  it("creates updated snapshots when Monthly Update saves only an exchange rate", async () => {
    const owner = await db.user.create({
      data: { email: "first-closing-rate@example.invalid" },
    });
    const [{ month: currentMonth }] = await db.$queryRaw<[{ month: Date }]>`
      SELECT date_trunc('month', CURRENT_DATE::TIMESTAMP) AS month
    `;
    const closingDate = toMonthTimestampEnd(currentMonth);
    await db.netWorthAsset.create({
      data: {
        createdById: owner.id,
        categoryId: holdingCategory,
        name: "Foreign account",
        currency: "CAD",
        quantities: { create: { timestamp: currentMonth, quantity: 100 } },
      },
    });
    await db.transaction.create({
      data: {
        createdById: owner.id,
        categoryId: expenseCategory,
        currency: "CAD",
        type: "EXPENSE",
        description: "Foreign expense",
        timestamp: closingDate,
        amount: 20,
      },
    });
    await caller(monthEndRouter, owner.id).save({
      month: currentMonth,
      stockPrices: [],
      exchangeRates: [
        { baseCurrency: "CAD", quoteCurrency: "EUR", value: 0.5 },
      ],
    });
    const [netWorth, cashFlow] = await Promise.all([
      db.netWorth.findFirstOrThrow({
        where: { createdById: owner.id, timestamp: closingDate },
      }),
      db.cashFlow.findFirstOrThrow({
        where: { createdById: owner.id, timestamp: currentMonth },
      }),
    ]);
    expect(netWorth.netValue.toNumber()).toBe(50);
    expect(cashFlow.expenses.toNumber()).toBe(10);
  });
  it("updates dependent valuations after closing prices and exchange rates change", async () => {
    const ticker = await db.stockTicker.create({
      data: { ticker: "FXTEST", exchange: "TEST", name: "FX stock" },
    });
    const asset = await db.netWorthAsset.create({
      data: {
        createdById: alice,
        categoryId: holdingCategory,
        name: "Foreign stock",
        currency: "USD",
        tickerId: ticker.id,
      },
    });
    await db.netWorthAssetQuantity.create({
      data: { netWorthAssetId: asset.id, timestamp: month, quantity: 10 },
    });
    await db.stockPriceHistory.create({
      data: { tickerId: ticker.id, timestamp: month, price: 10 },
    });
    await db.$executeRaw`SELECT update_net_worth_for_user_month(${alice}::TEXT, ${month}::TIMESTAMP, 'EUR'::TEXT)`;
    const before = await db.netWorth.findFirstOrThrow({
      where: {
        createdById: alice,
        timestamp: new Date("2024-03-31T00:00:00Z"),
      },
    });
    await caller(monthEndRouter, alice).save({
      month,
      stockPrices: [{ tickerId: ticker.id, value: 20 }],
      exchangeRates: [
        { baseCurrency: "USD", quoteCurrency: "EUR", value: 1.1 },
      ],
    });
    const after = await db.netWorth.findFirstOrThrow({
      where: {
        createdById: alice,
        timestamp: new Date("2024-03-31T00:00:00Z"),
      },
    });
    expect(after.netValue.minus(before.netValue).toNumber()).toBe(130);
    const history = await caller(netWorthAssetRouter, alice).getValueHistory({
      assetId: asset.id,
    });
    expect(history.items[0]?.valueInTarget.toNumber()).toBe(220);
  });
});

describe("net worth balance review", () => {
  it("clears confirmed balances for the month without changing valuations", async () => {
    const owner = await db.user.create({
      data: { email: "balance-review-integration@example.invalid" },
    });
    const asset = await db.netWorthAsset.create({
      data: {
        createdById: owner.id,
        categoryId: holdingCategory,
        name: "Savings",
        currency: "EUR",
        quantities: { create: { timestamp, quantity: 4000 } },
      },
    });
    const debt = await db.netWorthDebt.create({
      data: {
        createdById: owner.id,
        categoryId: holdingCategory,
        name: "Loan",
        currency: "EUR",
        quantities: { create: { timestamp, quantity: 1200 } },
      },
    });
    const snapshot = await db.netWorth.create({
      data: {
        createdById: owner.id,
        timestamp,
        totalAssets: 4000,
        totalDebts: 1200,
        netValue: 2800,
      },
    });

    const monthEnd = caller(monthEndRouter, owner.id);
    const before = await monthEnd.getBalanceReviews();
    expect(
      Object.fromEntries(
        before.map(({ id, amount, currency }) => [
          id,
          [amount.toString(), currency],
        ]),
      ),
    ).toEqual({ [asset.id]: ["4000", "EUR"], [debt.id]: ["1200", "EUR"] });
    await expect(
      caller(monthEndRouter, bob).confirmBalance({
        kind: "asset",
        id: asset.id,
      }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });

    await monthEnd.confirmBalance({ kind: "asset", id: asset.id });
    expect((await monthEnd.getBalanceReviews()).map(({ id }) => id)).toEqual([
      debt.id,
    ]);
    await monthEnd.confirmBalance({ kind: "debt", id: debt.id });
    const after = await monthEnd.getBalanceReviews();
    expect(after).toHaveLength(0);
    expect(
      await db.netWorth.findUnique({ where: { id: snapshot.id } }),
    ).toEqual(snapshot);
    expect(
      await db.netWorthAssetQuantity.count({
        where: { netWorthAssetId: asset.id },
      }),
    ).toBe(1);
    expect(
      await db.netWorthDebtQuantity.count({
        where: { netWorthDebtId: debt.id },
      }),
    ).toBe(1);

    await db.netWorthAsset.update({
      where: { id: asset.id },
      data: { balanceReviewedAt: timestamp },
    });
    expect((await monthEnd.getBalanceReviews()).map(({ id }) => id)).toEqual([
      asset.id,
    ]);
  });
});
