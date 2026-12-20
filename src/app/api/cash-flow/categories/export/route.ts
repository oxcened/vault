import { z } from "zod";
import { APP_CURRENCY } from "~/constants";
import { auth } from "~/server/auth";
import { db } from "~/server/db";
import { getCashFlowByCategory } from "~/server/services/cash-flow";
import { csvDownloadHeaders, csvText } from "~/server/utils/csv";

const utcDate = z
  .string()
  .datetime()
  .transform((value) => new Date(value));
const exportFilters = z
  .object({ from: utcDate.optional(), to: utcDate.optional() })
  .refine(({ from, to }) => !from || !to || from <= to);

export async function GET(request: Request) {
  const session = await auth();
  if (!session?.user?.id) {
    return new Response("Sign in to export category totals.", { status: 401 });
  }

  const params = new URL(request.url).searchParams;
  const filters = exportFilters.safeParse(Object.fromEntries(params));
  if (!filters.success) {
    return new Response("Invalid category export date range.", { status: 400 });
  }

  const categories = await getCashFlowByCategory({
    db,
    userId: session.user.id,
    ...filters.data,
  });
  const rows = categories.map(({ category, income, expenses }) =>
    [
      csvText(category),
      income.toFixed(),
      expenses.toFixed(),
      APP_CURRENCY,
    ].join(","),
  );
  const csv = ["\uFEFFCategory,Income,Expenses,Currency", ...rows, ""].join(
    "\r\n",
  );

  return new Response(csv, {
    headers: csvDownloadHeaders(
      "cash-flow-by-category.csv",
      params.get("downloadId"),
    ),
  });
}
