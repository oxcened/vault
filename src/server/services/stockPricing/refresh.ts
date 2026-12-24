import "server-only";

import { Prisma, type PrismaClient } from "@prisma/client";
import { TRPCError } from "@trpc/server";
import type { StockPriceSource } from "@prisma/client";
import { saveMarketDataChanges } from "~/server/services/marketData";
import {
  toMonthTimestamp,
  toMonthTimestampEnd,
  toNextMonthTimestamp,
} from "~/utils/date";
import {
  priceProviders,
  PriceProviderError,
  type AutomaticPriceSource,
  type PriceQuote,
} from "./providers";

import { getYahooExchangeSuffix } from "./yahooSymbol";

const QUOTE_MAX_AGE = 60 * 60_000;
const REFRESH_COOLDOWN = 5 * 60_000;
const QUOTE_BATCH_SIZE = 50;
const CHECK_IN_PROGRESS =
  "A price check is already in progress. Try again shortly.";
const NO_QUOTE =
  "No valid quote was returned. Check the ticker and exchange suffix.";

type RefreshScope =
  | { mode: "cron" }
  | { mode: "portfolio"; userId: string; assetId?: string }
  | { mode: "manual"; tickerId: string };

function validQuote(
  quote: PriceQuote | undefined,
  now: Date,
): quote is PriceQuote {
  return (
    !!quote &&
    Number.isFinite(quote.price) &&
    quote.price >= 1e-18 &&
    quote.price < 1e20 &&
    /^[A-Z]{3}$/.test(quote.currency) &&
    quote.quotedAt instanceof Date &&
    +quote.quotedAt > 0 &&
    +quote.quotedAt <= +now + 60_000
  );
}

function providerMessage(error: unknown) {
  if (error instanceof PriceProviderError) return error.message;
  return "The price provider is unavailable. Try again in a few minutes.";
}

function currencyMismatch(expected: string, actual: string) {
  return `The ticker is quoted in ${actual}. The asset currency must match (${expected} selected).`;
}

function invalidPricing(message: string) {
  return new TRPCError({ code: "BAD_REQUEST", message });
}

export async function saveStockTicker(
  db: PrismaClient,
  input: {
    id?: string;
    ticker: string;
    exchange: string;
    name: string;
    priceSource?: StockPriceSource;
  },
) {
  const { id, priceSource, ticker, exchange, name } = input;
  const listing = { ticker, exchange, name };
  const current = id
    ? await db.stockTicker.findUniqueOrThrow({ where: { id } })
    : undefined;
  const source = priceSource ?? current?.priceSource ?? "MANUAL";
  const provider = source === "MANUAL" ? undefined : priceProviders[source];
  const symbol = provider?.resolveSymbol(listing);
  const inferredExchange = symbol ? getYahooExchangeSuffix(symbol) : undefined;
  const data = { ...listing, exchange: exchange || (inferredExchange ?? "") };
  if (provider && !symbol) {
    throw invalidPricing(
      "Yahoo Finance could not resolve this listing. Use a matching exchange, or enter a full ticker such as VWCE.MI and leave Exchange blank.",
    );
  }
  if (
    current?.priceSymbol &&
    (data.ticker !== current.ticker || data.exchange !== current.exchange)
  ) {
    const existingProvider =
      current.priceSource === "MANUAL"
        ? priceProviders.YAHOO_FINANCE
        : priceProviders[current.priceSource];
    if (existingProvider.resolveSymbol(data) !== current.priceSymbol) {
      throw invalidPricing(
        "This ticker already has a verified symbol and shared price history. Use a new stock ticker for a different listing.",
      );
    }
  }

  let quote: PriceQuote | undefined;
  if (
    provider &&
    symbol &&
    (current?.priceSource !== source || current.priceSymbol !== symbol)
  ) {
    try {
      quote = (await provider.fetchQuotes([symbol])).get(symbol);
    } catch (error) {
      throw invalidPricing(providerMessage(error));
    }
    if (!validQuote(quote, new Date())) throw invalidPricing(NO_QUOTE);
    if (current?.quoteCurrency && current.quoteCurrency !== quote.currency) {
      throw invalidPricing(
        currencyMismatch(current.quoteCurrency, quote.currency),
      );
    }
  }

  try {
    return await saveMarketDataChanges(db, async (tx) => {
      const now = new Date();
      const quoteData =
        quote && symbol
          ? {
              priceSymbol: symbol,
              quoteCurrency: quote.currency,
              priceCheckedAt: now,
              priceAttemptedAt: now,
              lastQuoteAt: quote.quotedAt,
              priceError: null,
            }
          : {};

      const ticker = current
        ? await tx.stockTicker.update({
            where: {
              id: current.id,
              ticker: current.ticker,
              exchange: current.exchange,
              priceSource: current.priceSource,
            },
            data: { ...data, ...quoteData, priceSource: source },
          })
        : await tx.stockTicker.create({
            data: { ...data, ...quoteData, priceSource: source },
          });

      if (!quote) return { result: ticker };
      if (await hasCurrencyConflict(tx, ticker.id, quote.currency))
        throw invalidPricing(mixedCurrencyMessage);
      const price = await writeMonthlyPrice(tx, ticker.id, quote, now);
      return { result: ticker, stockPrices: price ? [price] : [] };
    });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      throw invalidPricing("This listing already belongs to a stock ticker.");
    }
    throw error;
  }
}

async function writeMonthlyPrice(
  tx: Prisma.TransactionClient,
  tickerId: string,
  quote: PriceQuote,
  now: Date,
) {
  const month = toMonthTimestamp(now);
  const existing = await tx.stockPriceHistory.findFirst({
    where: {
      tickerId,
      timestamp: { gte: month, lt: toNextMonthTimestamp(month) },
    },
    orderBy: { timestamp: "desc" },
  });
  // A zero-value placeholder from the legacy asset form can be filled by a quote.
  if (existing?.isClosing && existing.price.gt(0)) return null;
  const price = new Prisma.Decimal(quote.price).toDecimalPlaces(18);
  if (existing?.price.eq(price)) {
    await tx.stockPriceHistory.update({
      where: { id: existing.id },
      data: { updatedAt: now },
    });
    return null;
  }
  const data = {
    price,
    isClosing: false,
    confirmedAt: null,
    timestamp: toMonthTimestampEnd(month),
  };
  if (existing)
    return tx.stockPriceHistory.update({ where: { id: existing.id }, data });
  return tx.stockPriceHistory.create({ data: { ...data, tickerId } });
}

const mixedCurrencyMessage =
  "This stock ticker is linked to holdings with a different currency. Shared prices require a single quote currency.";

async function hasCurrencyConflict(
  tx: Prisma.TransactionClient,
  tickerId: string,
  currency: string,
) {
  return !!(await tx.netWorthAsset.findFirst({
    where: { tickerId, currency: { not: currency, mode: "insensitive" } },
    select: { id: true },
  }));
}

export async function refreshStockPrices(
  db: PrismaClient,
  scope: RefreshScope,
) {
  const where: Prisma.StockTickerWhereInput = {
    priceSource: { not: "MANUAL" },
    priceSymbol: { not: null },
  };
  if (scope.mode === "portfolio") {
    where.netWorthAssets = {
      some: { createdById: scope.userId, id: scope.assetId, archivedAt: null },
    };
  }
  if (scope.mode === "manual") where.id = scope.tickerId;
  const tickers = await db.stockTicker.findMany({
    where,
    orderBy: { id: "asc" },
  });
  if (scope.mode === "manual" && !tickers.length) {
    throw new TRPCError({
      code: "NOT_FOUND",
      message: "No automatically priced stock ticker found.",
    });
  }
  const summary = {
    updated: 0,
    refreshed: 0,
    cached: 0,
    failed: 0,
    error: undefined as string | undefined,
  };
  const maxAge = scope.mode === "manual" ? REFRESH_COOLDOWN : QUOTE_MAX_AGE;
  const startedAt = new Date();
  const freshSince = new Date(+startedAt - maxAge);
  const retryBefore = new Date(+startedAt - REFRESH_COOLDOWN);
  const groups = new Map<AutomaticPriceSource, typeof tickers>();
  const fail = (message: string) => {
    summary.failed++;
    summary.error ??= message;
  };

  for (const ticker of tickers) {
    const source = ticker.priceSource;
    if (source === "MANUAL") continue;
    if (ticker.priceCheckedAt && ticker.priceCheckedAt > freshSince) {
      summary.cached++;
      continue;
    }
    if (ticker.priceAttemptedAt && ticker.priceAttemptedAt > retryBefore) {
      fail(ticker.priceError ?? CHECK_IN_PROGRESS);
      continue;
    }
    const group = groups.get(source) ?? [];
    group.push(ticker);
    groups.set(source, group);
  }

  for (const [source, group] of groups) {
    for (let start = 0; start < group.length; start += QUOTE_BATCH_SIZE) {
      const batch = group.slice(start, start + QUOTE_BATCH_SIZE);
      const attemptedAt = new Date();
      // One atomic claim lets separate Vercel instances share the cooldown.
      const claimed = await db.$queryRaw<
        {
          id: string;
          priceSymbol: string;
          quoteCurrency: string | null;
          lastQuoteAt: Date | null;
        }[]
      >`
        UPDATE "StockTicker" SET "priceAttemptedAt" = ${attemptedAt}, "priceError" = NULL
        WHERE id IN (${Prisma.join(batch.map(({ id }) => id))})
          AND "priceSymbol" IS NOT NULL
          AND "priceSource" = ${source}::"StockPriceSource"
          AND ("priceAttemptedAt" IS NULL OR "priceAttemptedAt" <= ${retryBefore})
          AND ("priceCheckedAt" IS NULL OR "priceCheckedAt" <= ${freshSince})
        RETURNING id, "priceSymbol", "quoteCurrency", "lastQuoteAt"
      `;
      if (claimed.length < batch.length && scope.mode === "manual")
        fail(CHECK_IN_PROGRESS);
      if (!claimed.length) continue;

      let quotes = new Map<string, PriceQuote>();
      let failure: string | undefined;
      try {
        quotes = await priceProviders[source].fetchQuotes(
          claimed.map(({ priceSymbol }) => priceSymbol),
        );
      } catch (error) {
        failure = providerMessage(error);
      }

      const checkedAt = new Date();
      for (const ticker of claimed) {
        const { id, priceSymbol, quoteCurrency, lastQuoteAt } = ticker;
        const quote = quotes.get(priceSymbol);
        let message = failure;
        if (
          !validQuote(quote, checkedAt) ||
          (lastQuoteAt && quote.quotedAt < lastQuoteAt)
        ) {
          message ??= NO_QUOTE;
        } else if (quoteCurrency !== quote.currency) {
          message = currencyMismatch(
            quoteCurrency ?? "unknown",
            quote.currency,
          );
        }
        const where = {
          id,
          priceSymbol,
          priceSource: source,
          priceAttemptedAt: attemptedAt,
        };
        if (message || !quote) {
          const error = message ?? NO_QUOTE;
          await db.stockTicker.updateMany({
            where,
            data: { priceError: error },
          });
          fail(error);
          continue;
        }

        const outcome = await saveMarketDataChanges<{
          error?: string;
          updated: boolean;
        }>(db, async (tx) => {
          if (await hasCurrencyConflict(tx, id, quote.currency)) {
            await tx.stockTicker.updateMany({
              where,
              data: { priceError: mixedCurrencyMessage },
            });
            return { result: { error: mixedCurrencyMessage, updated: false } };
          }
          const saved = await tx.stockTicker.updateMany({
            where,
            data: { priceCheckedAt: checkedAt, lastQuoteAt: quote.quotedAt },
          });
          if (!saved.count)
            return { result: { error: CHECK_IN_PROGRESS, updated: false } };
          const price = await writeMonthlyPrice(tx, id, quote, checkedAt);
          return {
            result: { error: undefined, updated: !!price },
            stockPrices: price ? [price] : [],
          };
        });
        if (outcome.error) fail(outcome.error);
        else {
          summary.refreshed++;
          if (outcome.updated) summary.updated++;
        }
      }
    }
  }
  return summary;
}

const portfolioRefreshes = new Map<string, Promise<unknown>>();

export async function refreshPortfolioPrices(
  db: PrismaClient,
  userId: string,
  assetId?: string,
) {
  const key = JSON.stringify([userId, assetId]);
  let pending = portfolioRefreshes.get(key);
  if (!pending) {
    pending = refreshStockPrices(db, { mode: "portfolio", userId, assetId })
      .catch((error: unknown) =>
        console.error("Could not refresh portfolio prices", error),
      )
      .finally(() => portfolioRefreshes.delete(key));
    portfolioRefreshes.set(key, pending);
  }
  await pending;
}
