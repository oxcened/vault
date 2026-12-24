import { expect, it } from "vitest";
import { resolveYahooSymbol } from "./yahooSymbol";

it.each([
  [" vwce ", " Milan ", "VWCE.MI"],
  ["VWCE.MI", "MI", "VWCE.MI"],
  ["AAPL", "NASDAQ", "AAPL"],
  ["BRK.B", "NYSE", "BRK-B"],
  ["7203.T", "Tokyo", "7203.T"],
  ["VWCE.DE", "MI", undefined],
  ["VWCE", "Unknown", undefined],
  ["BAD,SYMBOL", "MI", undefined],
])("resolves %s on %s using the catalog entry", (ticker, exchange, symbol) => {
  expect(resolveYahooSymbol({ ticker, exchange })).toBe(symbol);
});
