import { PrismaClient } from "@prisma/client";
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import { APP_CURRENCY } from "~/constants";
import { toMonthTimestamp, toPreviousMonthTimestamp } from "~/utils/date";

vi.mock("server-only", () => ({}));
vi.mock("~/server/db", () => ({ db: {} }));
vi.mock("~/server/auth", () => ({ auth: vi.fn() }));
vi.mock("~/server/eventBus", () => ({ appEmitter: { emit: vi.fn() } }));

import { netWorthAssetRouter } from "~/server/api/routers/netWorthAsset";
import { monthEndRouter } from "~/server/api/routers/monthEnd";
import { stockTickerRouter } from "~/server/api/routers/stockTicker";
import {
  PriceProviderError,
  priceProviders,
} from "~/server/services/stockPricing/providers";
import { refreshStockPrices } from "~/server/services/stockPricing/refresh";

const url = process.env.TEST_DATABASE_URL;
if (
  !url ||
  new URL(url).hostname !== "127.0.0.1" ||
  new URL(url).pathname !== "/vault_test"
) {
  throw new Error("Integration tests require the isolated vault_test database");
}
const db = new PrismaClient({ datasources: { db: { url } } });
const fetchQuotes = vi.spyOn(priceProviders.YAHOO_FINANCE, "fetchQuotes");
let ownerId: string;
let otherId: string;
let categoryId: string;
const context = (userId?: string) => ({
  db,
  headers: new Headers(),
  session: userId ? { user: { id: userId }, expires: "2099-01-01" } : null,
});
const holdings = (userId: string) =>
  netWorthAssetRouter.createCaller(context(userId));
const tickers = (userId?: string) =>
  stockTickerRouter.createCaller(context(userId));
const asset = (tickerId: string) => ({
  name: "Holding",
  categoryId,
  tickerId,
  initialQuantity: "2",
  currency: APP_CURRENCY,
  isLiquid: false,
  includeInFire: false,
});
const listing = (ticker: string, exchange = "MI") => ({
  name: ticker,
  ticker,
  exchange,
});
const automatic = (ticker: string) => ({
  ...listing(ticker),
  priceSource: "YAHOO_FINANCE" as const,
});
const quotes = (
  symbol: string,
  price: number,
  minutesAgo = 0,
  currency = APP_CURRENCY,
) =>
  new Map([
    [
      symbol,
      { price, currency, quotedAt: new Date(Date.now() - minutesAgo * 60_000) },
    ],
  ]);
const priceRows = (tickerId: string) =>
  db.stockPriceHistory.findMany({
    where: { tickerId },
    orderBy: { timestamp: "asc" },
  });
async function age(tickerId: string, minutes: number) {
  const stale = new Date(Date.now() - minutes * 60_000);
  await db.stockTicker.update({
    where: { id: tickerId },
    data: { priceAttemptedAt: stale, priceCheckedAt: stale },
  });
}

beforeAll(async () => {
  categoryId = (
    await db.netWorthCategory.create({
      data: {
        name: "Automatic pricing integration",
        type: "ASSET",
        isStock: true,
      },
    })
  ).id;
});
beforeEach(async () => {
  await db.stockTicker.updateMany({
    where: { priceSource: "YAHOO_FINANCE" },
    data: { priceSource: "MANUAL" },
  });
  ownerId = (await db.user.create({ data: {} })).id;
  otherId = (await db.user.create({ data: {} })).id;
  fetchQuotes.mockReset().mockResolvedValue(new Map());
});
afterAll(async () => {
  await db.$disconnect();
});

describe("shared stock prices", () => {
  it("creates distinct Milan and Xetra listings without a second exchange input", async () => {
    fetchQuotes
      .mockResolvedValueOnce(quotes("VWCE.MI", 120))
      .mockResolvedValueOnce(quotes("VWCE.DE", 121));
    const catalog = tickers(ownerId);

    const milan = await catalog.create({
      ...automatic("VWCE.MI"),
      exchange: "",
    });
    const xetra = await catalog.create({
      ...automatic("VWCE.DE"),
      exchange: "",
    });

    expect(milan).toMatchObject({
      ticker: "VWCE.MI",
      exchange: "MI",
      priceSymbol: "VWCE.MI",
    });
    expect(xetra).toMatchObject({
      ticker: "VWCE.DE",
      exchange: "DE",
      priceSymbol: "VWCE.DE",
    });
    expect(milan.id).not.toBe(xetra.id);
    expect((await priceRows(milan.id))[0]?.price.toNumber()).toBe(120);
    expect((await priceRows(xetra.id))[0]?.price.toNumber()).toBe(121);
  });

  it("uses the ticker and exchange to enable Yahoo Finance for all linked holdings", async () => {
    const ticker = await tickers(ownerId).create(listing("SHARED"));
    const { id } = ticker;
    const previous = toPreviousMonthTimestamp(new Date());
    await db.stockPriceHistory.create({
      data: { tickerId: id, price: 90, timestamp: previous },
    });
    const first = (await holdings(otherId).create(asset(id))).asset;
    expect(ticker.priceSource).toBe("MANUAL");
    expect(fetchQuotes).not.toHaveBeenCalled();

    const update = { id, ...automatic("SHARED") };
    await expect(tickers(ownerId).update(update)).rejects.toThrow(
      "No valid quote",
    );
    fetchQuotes.mockResolvedValueOnce(quotes("SHARED.MI", 100, 1, "USD"));
    await expect(tickers(ownerId).update(update)).rejects.toThrow(
      "different currency",
    );
    fetchQuotes.mockResolvedValueOnce(quotes("SHARED.MI", 100, 1));
    expect(await tickers(ownerId).update(update)).toMatchObject({
      priceSource: "YAHOO_FINANCE",
      priceSymbol: "SHARED.MI",
      quoteCurrency: APP_CURRENCY,
    });

    const second = (await holdings(ownerId).create(asset(id))).asset;
    expect(fetchQuotes.mock.calls).toEqual([
      [["SHARED.MI"]],
      [["SHARED.MI"]],
      [["SHARED.MI"]],
    ]);
    expect((await priceRows(id)).map(({ price }) => Number(price))).toEqual([
      90, 100,
    ]);
    expect(
      (
        await holdings(otherId).getDetailById({ id: first.id })
      ).computedValue?.toNumber(),
    ).toBe(200);
    expect(
      (await holdings(ownerId).getDetailById({ id: second.id }))
        .latestStockPrice?.updatedAt,
    ).toBeInstanceOf(Date);
    await expect(
      holdings(ownerId).create({ ...asset(id), currency: "USD" }),
    ).rejects.toThrow("quoted in");

    fetchQuotes.mockResolvedValueOnce(quotes("SHARED.MI", 100));
    await expect(
      tickers(ownerId).create(automatic("SHARED.MI")),
    ).rejects.toThrow("already belongs");
    await expect(
      tickers(ownerId).update({ ...update, ticker: "WRONG" }),
    ).rejects.toThrow("shared price history");
  });

  it("coalesces concurrent refreshes and refreshes stale portfolio quotes only for held tickers", async () => {
    const symbol = "COOLDOWN.MI";
    fetchQuotes.mockResolvedValueOnce(quotes(symbol, 10, 10));
    const { id } = await tickers(ownerId).create(automatic("COOLDOWN"));
    const first = (await holdings(ownerId).create(asset(id))).asset;
    await holdings(otherId).create(asset(id));
    await expect(tickers().refreshPrice({ id })).rejects.toMatchObject({
      code: "UNAUTHORIZED",
    });
    await expect(tickers(ownerId).refreshPrice({ id })).resolves.toMatchObject({
      cached: 1,
    });
    await age(id, 6);
    await holdings(ownerId).getAll({ date: new Date() });
    expect(fetchQuotes).toHaveBeenCalledTimes(1);

    fetchQuotes.mockImplementationOnce(async () => {
      await new Promise((resolve) => setTimeout(resolve, 50));
      return quotes(symbol, 12, 5);
    });
    await Promise.all([
      tickers(ownerId).refreshPrice({ id }),
      tickers(otherId).refreshPrice({ id }),
    ]);
    expect(fetchQuotes).toHaveBeenCalledTimes(2);
    expect((await priceRows(id)).map(({ price }) => Number(price))).toEqual([
      12,
    ]);
    expect(
      (
        await db.netWorth.findFirstOrThrow({
          where: { createdById: otherId },
          orderBy: { timestamp: "desc" },
        })
      ).totalAssets.toNumber(),
    ).toBe(24);

    await age(id, 61);
    await holdings(ownerId).getAll({
      date: toPreviousMonthTimestamp(new Date()),
      snapshot: true,
    });
    expect(fetchQuotes).toHaveBeenCalledTimes(2);
    fetchQuotes.mockResolvedValueOnce(quotes(symbol, 14, 1));
    const current = await holdings(ownerId).getAll({ date: new Date() });
    expect(
      current.find((row) => row.assetId === first.id)?.valueInTarget.toNumber(),
    ).toBe(28);
  });

  it("retains the shared price when a provider fails or returns invalid data", async () => {
    const symbol = "FAILING.MI";
    fetchQuotes.mockResolvedValueOnce(quotes(symbol, 25, 10));
    const { id } = await tickers(ownerId).create(automatic("FAILING"));
    const original = await priceRows(id);
    await age(id, 61);
    fetchQuotes.mockRejectedValueOnce(
      new PriceProviderError("Rate limited. Try again in a few minutes."),
    );
    await expect(tickers(ownerId).refreshPrice({ id })).resolves.toMatchObject({
      failed: 1,
      error: "Rate limited. Try again in a few minutes.",
    });
    await tickers(ownerId).refreshPrice({ id });
    expect(fetchQuotes).toHaveBeenCalledTimes(2);
    for (const invalidPrice of [NaN, 0, -1, Infinity]) {
      await age(id, 61);
      fetchQuotes.mockResolvedValueOnce(quotes(symbol, invalidPrice));
      await expect(
        tickers(ownerId).refreshPrice({ id }),
      ).resolves.toMatchObject({ failed: 1 });
    }
    await age(id, 61);
    fetchQuotes.mockResolvedValueOnce(quotes(symbol, 28, 1, "USD"));
    const mismatch = await tickers(ownerId).refreshPrice({ id });
    expect(mismatch.error).toContain("quoted in USD");
    expect(await priceRows(id)).toEqual(original);
  });

  it("updates unheld catalog tickers by cron and preserves confirmed closing prices", async () => {
    const symbol = "CRON.MI";
    fetchQuotes.mockResolvedValueOnce(quotes(symbol, 30, 10));
    const { id } = await tickers(ownerId).create(automatic("CRON"));
    await age(id, 61);
    await holdings(ownerId).getAll({ date: new Date() });
    expect(fetchQuotes).toHaveBeenCalledTimes(1);

    fetchQuotes.mockResolvedValueOnce(quotes(symbol, 35, 5));
    await expect(
      refreshStockPrices(db, { mode: "cron" }),
    ).resolves.toMatchObject({ updated: 1, refreshed: 1 });
    expect((await priceRows(id)).map(({ price }) => Number(price))).toEqual([
      35,
    ]);

    await monthEndRouter.createCaller(context(ownerId)).save({
      month: toMonthTimestamp(new Date()),
      stockPrices: [{ tickerId: id, value: 36 }],
      exchangeRates: [],
    });
    await age(id, 61);
    fetchQuotes.mockResolvedValueOnce(quotes(symbol, 40, 1));
    await expect(
      refreshStockPrices(db, { mode: "cron" }),
    ).resolves.toMatchObject({ updated: 0, refreshed: 1 });
    const closed = await priceRows(id);
    expect(closed[0]?.price.toNumber()).toBe(36);
    expect(closed[0]?.isClosing).toBe(true);

    const catalog = await tickers(ownerId).getAll();
    const listed = catalog.find((ticker) => ticker.id === id);
    expect(listed).toBeDefined();
    const draft = {
      ...listed,
      id,
      ...listing("CRON"),
      priceSource: "MANUAL" as const,
      priceSymbol: "WRONG.MI",
    };
    const manual = await tickers(ownerId).update(draft);
    expect(manual.priceSymbol).toBe(symbol);
    await age(id, 61);
    await refreshStockPrices(db, { mode: "cron" });
    expect(fetchQuotes).toHaveBeenCalledTimes(3);
    expect(await priceRows(id)).toEqual(closed);
    await expect(tickers(ownerId).refreshPrice({ id })).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
  });
});
