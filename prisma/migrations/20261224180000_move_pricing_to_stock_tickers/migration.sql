BEGIN;

-- The first pricing migration shipped with an asset-level draft. Keep its
-- migration history intact and remove its unused storage only when empty.
LOCK TABLE "NetWorthAsset", "CachedAssetQuote", "AssetPriceHistory" IN ACCESS EXCLUSIVE MODE;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM "AssetPriceHistory")
    OR EXISTS (SELECT 1 FROM "CachedAssetQuote" WHERE "price" IS NOT NULL)
    OR EXISTS (
      SELECT 1 FROM "NetWorthAsset"
      WHERE "priceSource" <> 'MANUAL' OR "priceSymbol" IS NOT NULL
    )
  THEN
    RAISE EXCEPTION 'Asset-level pricing records exist and must be transferred before moving pricing to stock tickers';
  END IF;
END
$$;

CREATE TYPE "StockPriceSource" AS ENUM ('MANUAL', 'YAHOO_FINANCE');

ALTER TABLE "StockTicker"
ADD COLUMN "priceSource" "StockPriceSource" NOT NULL DEFAULT 'MANUAL',
ADD COLUMN "priceSymbol" TEXT,
ADD COLUMN "quoteCurrency" TEXT,
ADD COLUMN "priceAttemptedAt" TIMESTAMP(3),
ADD COLUMN "priceCheckedAt" TIMESTAMP(3),
ADD COLUMN "lastQuoteAt" TIMESTAMP(3),
ADD COLUMN "priceError" TEXT;

CREATE UNIQUE INDEX "StockTicker_priceSymbol_key" ON "StockTicker"("priceSymbol");

ALTER TABLE "StockPriceHistory" ADD COLUMN "updatedAt" TIMESTAMP(3);
UPDATE "StockPriceHistory" SET "updatedAt" = COALESCE("confirmedAt", "timestamp");
ALTER TABLE "StockPriceHistory"
ALTER COLUMN "updatedAt" SET NOT NULL,
ALTER COLUMN "updatedAt" SET DEFAULT CURRENT_TIMESTAMP;

CREATE OR REPLACE FUNCTION get_asset_values_for_user_month(
  input_user_id TEXT,
  input_timestamp TIMESTAMP,
  input_target_currency TEXT
)
RETURNS TABLE (
  "quantityId" TEXT,
  "createdById" TEXT,
  "timestamp" TIMESTAMP,
  "quantity" NUMERIC,
  "assetCurrency" TEXT,
  "tickerId" TEXT,
  "stockPrice" NUMERIC,
  "stockPriceId" TEXT,
  "fxRate" NUMERIC,
  "exchangeRateId" TEXT,
  "valueInTarget" NUMERIC,
  "assetId" TEXT,
  "assetName" TEXT,
  "stockTicker" TEXT,
  "categoryId" TEXT,
  "categoryName" TEXT,
  "assetArchivedAt" TIMESTAMP,
  "isLiquid" BOOLEAN
) AS $$
BEGIN
  RETURN QUERY
  SELECT
    aq."id",
    a."createdById",
    aq."timestamp",
    aq."quantity",
    a."currency",
    a."tickerId",
    sp."price",
    sp."id",
    fx."rate",
    fx."id",
    COALESCE(aq."quantity", 0)
      * COALESCE(sp."price", 1)
      * COALESCE(fx."rate", 1),
    a."id" AS "assetId",
    a."name" AS "assetName",
    st."ticker" AS "stockTicker",
    c."id" AS "categoryId",
    c."name" AS "categoryName",
    a."archivedAt" AS "assetArchivedAt",
    a."isLiquid" AS "isLiquid"
  FROM "NetWorthAsset" a
  JOIN "NetWorthCategory" c ON a."categoryId" = c."id"
  LEFT JOIN "StockTicker" st ON a."tickerId" = st."id"
  LEFT JOIN LATERAL (
    SELECT aq.*
    FROM "NetWorthAssetQuantity" aq
    WHERE aq."netWorthAssetId" = a."id"
      AND aq."timestamp" < (date_trunc('month', input_timestamp) + INTERVAL '1 month')
    ORDER BY aq."timestamp" DESC
    LIMIT 1
  ) aq ON TRUE
  LEFT JOIN LATERAL (
    SELECT sp."price", sp."id"
    FROM "StockPriceHistory" sp
    WHERE sp."tickerId" = a."tickerId"
      AND sp."timestamp" < (date_trunc('month', input_timestamp) + INTERVAL '1 month')
    ORDER BY sp."timestamp" DESC
    LIMIT 1
  ) sp ON TRUE
  LEFT JOIN LATERAL (
    SELECT fx."rate", fx."quoteCurrency", fx."id"
    FROM "ExchangeRate" fx
    WHERE fx."baseCurrency" = a."currency"
      AND fx."quoteCurrency" = input_target_currency
      AND fx."timestamp" < (date_trunc('month', input_timestamp) + INTERVAL '1 month')
    ORDER BY fx."timestamp" DESC
    LIMIT 1
  ) fx ON a."currency" <> input_target_currency
  WHERE a."createdById" = input_user_id;
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION get_asset_value_history(
  input_user_id TEXT,
  input_asset_id TEXT,
  input_target_currency TEXT
)
RETURNS TABLE (
  "assetTimestamp" TIMESTAMP,
  "quantity" NUMERIC,
  "quantityId" TEXT,
  "stockPrice" NUMERIC,
  "stockPriceId" TEXT,
  "fxRate" NUMERIC,
  "fxRateId" TEXT,
  "quantityIsCarried" BOOLEAN,
  "stockPriceIsCarried" BOOLEAN,
  "fxRateIsCarried" BOOLEAN,
  "valueInTarget" NUMERIC
) AS $$
DECLARE
  asset_currency TEXT;
  asset_ticker TEXT;
BEGIN
  SELECT a."currency", a."tickerId"
  INTO asset_currency, asset_ticker
  FROM "NetWorthAsset" a
  WHERE a."id" = input_asset_id
    AND a."createdById" = input_user_id;

  RETURN QUERY
  WITH first_quantity_month AS (
    SELECT DATE_TRUNC('month', MIN("timestamp")) AS month
    FROM "NetWorthAssetQuantity"
    WHERE "netWorthAssetId" = input_asset_id
  ),
  raw_months AS (
    SELECT DATE_TRUNC('month', "timestamp") AS month
    FROM "NetWorthAssetQuantity"
    WHERE "netWorthAssetId" = input_asset_id
    UNION
    SELECT DATE_TRUNC('month', "timestamp") AS month
    FROM "StockPriceHistory"
    WHERE "tickerId" = asset_ticker
    UNION
    SELECT DATE_TRUNC('month', "timestamp") AS month
    FROM "ExchangeRate"
    WHERE "baseCurrency" = asset_currency
      AND "quoteCurrency" = input_target_currency
  ),
  all_months AS (
    SELECT raw_months.month
    FROM raw_months, first_quantity_month
    WHERE raw_months.month >= first_quantity_month.month
  ),
  monthly_values AS (
    SELECT
      m.month,
      q.id AS quantity_id,
      q.quantity,
      q.timestamp AS quantity_timestamp,
      s.id AS stock_price_id,
      s.price AS stock_price,
      s.timestamp AS stock_price_timestamp,
      f.id AS fx_rate_id,
      f.rate AS fx_rate,
      f.timestamp AS fx_rate_timestamp
    FROM all_months m
    LEFT JOIN LATERAL (
      SELECT q."id", q."quantity", q."timestamp"
      FROM "NetWorthAssetQuantity" q
      WHERE q."netWorthAssetId" = input_asset_id
        AND q."timestamp" < m.month + INTERVAL '1 month'
      ORDER BY q."timestamp" DESC
      LIMIT 1
    ) q ON TRUE
    LEFT JOIN LATERAL (
      SELECT s."id", s."price", s."timestamp"
      FROM "StockPriceHistory" s
      WHERE s."tickerId" = asset_ticker
        AND s."timestamp" < m.month + INTERVAL '1 month'
      ORDER BY s."timestamp" DESC
      LIMIT 1
    ) s ON TRUE
    LEFT JOIN LATERAL (
      SELECT f."id", f."rate", f."timestamp"
      FROM "ExchangeRate" f
      WHERE f."baseCurrency" = asset_currency
        AND f."quoteCurrency" = input_target_currency
        AND f."timestamp" < m.month + INTERVAL '1 month'
      ORDER BY f."timestamp" DESC
      LIMIT 1
    ) f ON TRUE
  )
  SELECT
    mv.month AS "assetTimestamp",
    mv.quantity,
    mv.quantity_id AS "quantityId",
    mv.stock_price AS "stockPrice",
    mv.stock_price_id AS "stockPriceId",
    mv.fx_rate AS "fxRate",
    mv.fx_rate_id AS "fxRateId",
    DATE_TRUNC('month', mv.quantity_timestamp) <> mv.month AS "quantityIsCarried",
    DATE_TRUNC('month', mv.stock_price_timestamp) <> mv.month AS "stockPriceIsCarried",
    DATE_TRUNC('month', mv.fx_rate_timestamp) <> mv.month AS "fxRateIsCarried",
    COALESCE(mv.quantity, 0) * COALESCE(mv.stock_price, 1) * COALESCE(mv.fx_rate, 1) AS "valueInTarget"
  FROM monthly_values mv
  ORDER BY mv.month DESC;
END;
$$ LANGUAGE plpgsql;

DROP FUNCTION get_effective_asset_price(TEXT, TEXT, TEXT, TIMESTAMP);

ALTER TABLE "NetWorthAsset"
DROP COLUMN "priceSource",
DROP COLUMN "priceSymbol";

DROP TABLE "AssetPriceHistory";
DROP TABLE "CachedAssetQuote";
DROP TYPE "AssetPriceSource";

COMMIT;
