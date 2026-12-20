import { Prisma, type PrismaClient } from "@prisma/client";
import { APP_CURRENCY } from "~/constants";

type CategoryTotals = {
  categoryId: string;
  category: string;
  expenses: Prisma.Decimal;
  income: Prisma.Decimal;
  netFlow: Prisma.Decimal;
};

export async function getCashFlowByCategory({
  db,
  userId,
  from,
  to,
}: {
  db: Pick<PrismaClient, "$queryRaw">;
  userId: string;
  from?: Date;
  to?: Date;
}): Promise<CategoryTotals[]> {
  return db.$queryRaw`
    SELECT
      category.id AS "categoryId",
      category.name AS category,
      COALESCE(SUM(conversion.converted_amount) FILTER (WHERE tx.type = 'EXPENSE'), 0) AS expenses,
      COALESCE(SUM(conversion.converted_amount) FILTER (WHERE tx.type = 'INCOME'), 0) AS income,
      SUM(CASE WHEN tx.type = 'EXPENSE' THEN -conversion.converted_amount ELSE conversion.converted_amount END) AS "netFlow"
    FROM "Transaction" AS tx
    JOIN "TransactionCategory" AS category ON category.id = tx."categoryId"
    CROSS JOIN LATERAL get_transaction_conversion_details(
      tx.amount, tx.currency, tx."timestamp", ${APP_CURRENCY}::TEXT
    ) AS conversion
    WHERE tx."createdById" = ${userId}
      AND tx.status = 'POSTED'
      AND tx.type IN ('INCOME', 'EXPENSE')
      ${from ? Prisma.sql`AND tx."timestamp" >= ${from}::TIMESTAMP` : Prisma.empty}
      ${to ? Prisma.sql`AND tx."timestamp" <= ${to}::TIMESTAMP` : Prisma.empty}
    GROUP BY category.id, category.name
    ORDER BY ABS(SUM(CASE WHEN tx.type = 'EXPENSE' THEN -conversion.converted_amount ELSE conversion.converted_amount END)) DESC, category.name
  `;
}
