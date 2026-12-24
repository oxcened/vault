import "server-only";

import type { StockPriceSource } from "@prisma/client";
import YahooFinance from "yahoo-finance2";
import { resolveYahooSymbol } from "./yahooSymbol";

export type AutomaticPriceSource = Exclude<StockPriceSource, "MANUAL">;

export type PriceQuote = {
  price: number;
  currency: string;
  quotedAt: Date;
};

interface PriceProvider {
  resolveSymbol(ticker: {
    ticker: string;
    exchange: string;
  }): string | undefined;
  fetchQuotes(symbols: string[]): Promise<Map<string, PriceQuote>>;
}

export class PriceProviderError extends Error {}

const yahoo = new YahooFinance({
  suppressNotices: ["yahooSurvey", "ripHistorical"],
});

export const priceProviders: Record<AutomaticPriceSource, PriceProvider> = {
  YAHOO_FINANCE: {
    resolveSymbol: resolveYahooSymbol,
    async fetchQuotes(symbols) {
      try {
        const results: unknown = await yahoo.quote(
          symbols,
          {
            fields: [
              "symbol",
              "regularMarketPrice",
              "regularMarketTime",
              "currency",
            ],
          },
          {
            fetchOptions: {
              signal: AbortSignal.timeout(8_000),
              cache: "no-store",
            },
          },
        );
        const quotes = new Map<string, PriceQuote>();
        if (!Array.isArray(results)) return quotes;
        for (const quote of results as unknown[]) {
          if (!quote || typeof quote !== "object") continue;
          if (
            !("symbol" in quote) ||
            typeof quote.symbol !== "string" ||
            !("regularMarketPrice" in quote) ||
            typeof quote.regularMarketPrice !== "number" ||
            !("regularMarketTime" in quote) ||
            !(quote.regularMarketTime instanceof Date) ||
            !("currency" in quote) ||
            typeof quote.currency !== "string"
          )
            continue;
          const { regularMarketPrice, regularMarketTime, currency } = quote;
          // Yahoo reports some London listings in pence, including GBp and GBX.
          const inPence = currency === "GBp" || currency === "GBX";
          quotes.set(quote.symbol.toUpperCase(), {
            price: inPence ? regularMarketPrice / 100 : regularMarketPrice,
            currency: inPence ? "GBP" : currency.toUpperCase(),
            quotedAt: regularMarketTime,
          });
        }
        return quotes;
      } catch (error) {
        if (
          error instanceof Error &&
          (("code" in error && error.code === 429) ||
            /429|too many requests/i.test(error.message))
        ) {
          throw new PriceProviderError(
            "Yahoo Finance is rate limiting requests. Try again in a few minutes.",
          );
        }
        throw new PriceProviderError(
          "Yahoo Finance is unavailable. Try again in a few minutes.",
        );
      }
    },
  },
};
