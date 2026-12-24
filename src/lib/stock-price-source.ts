export const stockPriceSources = ["MANUAL", "YAHOO_FINANCE"] as const;
export type StockPriceSource = (typeof stockPriceSources)[number];

export const stockPriceSourceLabels: Record<StockPriceSource, string> = {
  MANUAL: "Manual",
  YAHOO_FINANCE: "Yahoo Finance",
};
