import * as yup from "yup";
import {
  stockPriceSources,
  type StockPriceSource,
} from "~/lib/stock-price-source";

import { getYahooExchangeSuffix } from "~/server/services/stockPricing/yahooSymbol";

export const createStockTickerSchema = yup.object({
  name: yup.string().label("Name").required(),
  ticker: yup.string().label("Ticker").required(),
  exchange: yup
    .string()
    .trim()
    .ensure()
    .label("Exchange")
    .when(["priceSource", "ticker"], {
      is: (source: StockPriceSource | undefined, ticker: string | undefined) =>
        source !== "YAHOO_FINANCE" ||
        !ticker ||
        !getYahooExchangeSuffix(ticker),
      then: (schema) => schema.required(),
    }),
  priceSource: yup
    .mixed<StockPriceSource>()
    .oneOf(stockPriceSources)
    .optional(),
});

export type CreateStockTicker = yup.InferType<typeof createStockTickerSchema>;

export const updateStockTickerSchema = createStockTickerSchema.concat(
  yup.object({
    id: yup.string().required(),
  }),
);

export type UpdateStockTicker = yup.InferType<typeof updateStockTickerSchema>;
