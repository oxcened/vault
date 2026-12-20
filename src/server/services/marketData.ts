import {
  Prisma,
  type ExchangeRate,
  type PrismaClient,
  type StockPriceHistory,
} from "@prisma/client";
import { APP_CURRENCY } from "~/constants";

type StockPriceChange = Pick<StockPriceHistory, "tickerId" | "timestamp">;
type ExchangeRateChange = Pick<
  ExchangeRate,
  "baseCurrency" | "quoteCurrency" | "timestamp"
>;

export async function saveMarketDataChanges<T>(
  db: PrismaClient,
  write: (tx: Prisma.TransactionClient) => Promise<{
    result: T;
    stockPrices?: StockPriceChange[];
    exchangeRates?: ExchangeRateChange[];
  }>,
): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await db.$transaction(
        async (tx) => {
          const {
            result,
            stockPrices = [],
            exchangeRates = [],
          } = await write(tx);
          await recomputeMarketDataSnapshots(tx, stockPrices, exchangeRates);
          return result;
        },
        { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
      );
    } catch (error) {
      // Concurrent market-data writes can affect the same user's snapshot.
      if (
        attempt === 3 ||
        !(error instanceof Prisma.PrismaClientKnownRequestError) ||
        (error.code !== "P2034" &&
          !(error.code === "P2010" && error.meta?.code === "40001"))
      ) {
        throw error;
      }
    }
  }
}

async function recomputeMarketDataSnapshots(
  tx: Prisma.TransactionClient,
  stockPrices: StockPriceChange[],
  exchangeRates: ExchangeRateChange[],
) {
  const changes = [
    ...stockPrices.map(
      ({ tickerId, timestamp }) =>
        Prisma.sql`('stock', ${tickerId}::TEXT, ${timestamp}::TIMESTAMP)`,
    ),
    ...exchangeRates
      .filter(
        ({ baseCurrency, quoteCurrency }) =>
          baseCurrency !== APP_CURRENCY && quoteCurrency === APP_CURRENCY,
      )
      .map(
        ({ baseCurrency, timestamp }) =>
          Prisma.sql`('fx', ${baseCurrency}::TEXT, ${timestamp}::TIMESTAMP)`,
      ),
  ];
  if (!changes.length) return;

  // Net worth uses month-end values. Cash flow converts each posted transaction
  // using the rate effective at its timestamp.
  await tx.$executeRaw`
    WITH changes(kind, input_key, changed_at) AS (VALUES ${Prisma.join(changes)}),
    market_periods AS (
      SELECT DISTINCT change.*, next_entry."timestamp" AS superseded_at
      FROM changes change
      LEFT JOIN LATERAL (
        SELECT price."timestamp"
        FROM "StockPriceHistory" price
        WHERE change.kind = 'stock'
          AND price."tickerId" = change.input_key
          AND price."timestamp" > change.changed_at
        UNION ALL
        SELECT rate."timestamp"
        FROM "ExchangeRate" rate
        WHERE change.kind = 'fx'
          AND rate."baseCurrency" = change.input_key
          AND rate."quoteCurrency" = ${APP_CURRENCY}
          AND rate."timestamp" > change.changed_at
        ORDER BY "timestamp"
        LIMIT 1
      ) next_entry ON TRUE
    ),
    holding_quantities AS (
      SELECT asset."createdById" AS user_id, period.changed_at,
             period.superseded_at, quantity."timestamp" AS quantity_at
      FROM market_periods period
      JOIN "NetWorthAsset" asset ON
        (period.kind = 'stock' AND asset."tickerId" = period.input_key)
        OR (period.kind = 'fx' AND asset."currency" = period.input_key)
      JOIN "NetWorthAssetQuantity" quantity ON quantity."netWorthAssetId" = asset."id"
      UNION ALL
      SELECT debt."createdById", period.changed_at, period.superseded_at, quantity."timestamp"
      FROM market_periods period
      JOIN "NetWorthDebt" debt ON period.kind = 'fx' AND debt."currency" = period.input_key
      JOIN "NetWorthDebtQuantity" quantity ON quantity."netWorthDebtId" = debt."id"
    ),
    holding_periods AS (
      SELECT user_id, changed_at, superseded_at, MIN(quantity_at) AS first_quantity_at
      FROM holding_quantities
      GROUP BY user_id, changed_at, superseded_at
    ),
    net_worth_months AS (
      SELECT DISTINCT holding.user_id, snapshot.month
      FROM holding_periods holding
      CROSS JOIN LATERAL generate_series(
        date_trunc('month', GREATEST(holding.changed_at, holding.first_quantity_at)),
        LEAST(
          date_trunc('month', CURRENT_DATE::TIMESTAMP),
          date_trunc('month', holding.superseded_at) - INTERVAL '1 month'
        ),
        INTERVAL '1 month'
      ) AS snapshot(month)
    ),
    cash_flow_months AS (
      SELECT DISTINCT entry."createdById" AS user_id, date_trunc('month', entry."timestamp") AS month
      FROM market_periods period
      JOIN "Transaction" entry ON entry."currency" = period.input_key
      WHERE period.kind = 'fx'
        AND entry."status" = 'POSTED'
        AND entry."timestamp" >= period.changed_at
        AND entry."timestamp" < LEAST(
          period.superseded_at,
          date_trunc('month', CURRENT_DATE::TIMESTAMP) + INTERVAL '1 month'
        )
    ),
    affected_snapshots AS (
      SELECT 'NetWorth' AS kind, user_id, month FROM net_worth_months
      UNION ALL
      SELECT 'CashFlow', user_id, month FROM cash_flow_months
    )
    SELECT CASE kind
      WHEN 'NetWorth' THEN update_net_worth_for_user_month(user_id, month, ${APP_CURRENCY}::TEXT)
      WHEN 'CashFlow' THEN update_cash_flow_for_user_month(user_id, month, ${APP_CURRENCY}::TEXT)
    END
    FROM affected_snapshots
    ORDER BY kind, user_id, month
  `;
}
