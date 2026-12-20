import { TransactionType } from "@prisma/client";
import type { Prisma } from "@prisma/client";
import { z } from "zod";
import { auth } from "~/server/auth";
import { db } from "~/server/db";

const exportFilters = z
  .object({
    from: z
      .string()
      .datetime()
      .transform((value) => new Date(value))
      .optional(),
    to: z
      .string()
      .datetime()
      .transform((value) => new Date(value))
      .optional(),
    types: z.array(z.nativeEnum(TransactionType)),
    categoryIds: z.array(z.string().min(1)),
    query: z.string().trim().optional(),
  })
  .refine(({ from, to }) => !from || !to || from <= to);

const batchSize = 500;
const csvHeader =
  "\uFEFFID,Timestamp (UTC),Description,Category,Type,Status,Amount,Currency\r\n";

function csvText(value: string) {
  // Spreadsheet apps may interpret user-entered text as a formula.
  const safeValue = /^[\t\r\n]|^\s*[=+\-@＝＋－＠]/u.test(value)
    ? "'" + value
    : value;
  return '"' + safeValue.replaceAll('"', '""') + '"';
}

async function* exportRows(where: Prisma.TransactionWhereInput) {
  let last: { timestamp: Date; id: string } | undefined;

  while (true) {
    const batch = await db.transaction.findMany({
      where: {
        ...where,
        OR: last
          ? [
              { timestamp: { lt: last.timestamp } },
              { timestamp: last.timestamp, id: { gt: last.id } },
            ]
          : undefined,
      },
      orderBy: [{ timestamp: "desc" }, { id: "asc" }],
      take: batchSize,
      select: {
        id: true,
        timestamp: true,
        description: true,
        category: { select: { name: true } },
        type: true,
        status: true,
        amount: true,
        currency: true,
      },
    });

    if (!batch.length) return;

    yield batch
      .map((transaction) =>
        [
          csvText(transaction.id),
          transaction.timestamp.toISOString(),
          csvText(transaction.description),
          csvText(transaction.category.name),
          transaction.type,
          transaction.status,
          transaction.amount.toFixed(),
          csvText(transaction.currency),
        ].join(","),
      )
      .join("\r\n") + "\r\n";

    if (batch.length < batchSize) return;
    last = batch.at(-1);
  }
}

export async function GET(request: Request) {
  const session = await auth();
  if (!session?.user?.id) {
    return new Response("Sign in to export transactions.", { status: 401 });
  }

  const params = new URL(request.url).searchParams;
  const filters = exportFilters.safeParse({
    ...Object.fromEntries(params),
    types: params.getAll("type"),
    categoryIds: params.getAll("categoryId"),
  });
  if (!filters.success) {
    return new Response("Invalid transaction export filters.", { status: 400 });
  }

  const { from, to, types, categoryIds, query } = filters.data;
  const rows = exportRows({
    createdById: session.user.id,
    timestamp: { gte: from, lte: to },
    type: types.length ? { in: types } : undefined,
    categoryId: categoryIds.length ? { in: categoryIds } : undefined,
    description: query ? { contains: query, mode: "insensitive" } : undefined,
  });
  const firstBatch = await rows.next();
  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(encoder.encode(csvHeader + (firstBatch.value ?? "")));
      if (firstBatch.done) controller.close();
    },
    async pull(controller) {
      const batch = await rows.next();
      if (batch.done) controller.close();
      else controller.enqueue(encoder.encode(batch.value));
    },
    async cancel() {
      await rows.return(undefined);
    },
  });

  const headers = new Headers({
    "Cache-Control": "private, no-store",
    "Content-Disposition": 'attachment; filename="transactions.csv"',
    "Content-Type": "text/csv; charset=utf-8",
  });
  const downloadId = z
    .string()
    .regex(/^[a-f0-9]{32}$/)
    .safeParse(params.get("downloadId"));
  if (downloadId.success) {
    // Let the page know the browser can start saving the streamed response.
    headers.append(
      "Set-Cookie",
      `transaction-export-${downloadId.data}=ready; Path=/; Max-Age=120; SameSite=Strict`,
    );
  }

  return new Response(stream, { headers });
}
