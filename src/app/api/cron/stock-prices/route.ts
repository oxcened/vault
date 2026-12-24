import { db } from "~/server/db";
import { env } from "~/env";
import { refreshStockPrices } from "~/server/services/stockPricing/refresh";

export const runtime = "nodejs";
export const maxDuration = 300;

export async function GET(request: Request) {
  if (
    !env.CRON_SECRET ||
    request.headers.get("authorization") !== `Bearer ${env.CRON_SECRET}`
  ) {
    return new Response("Unauthorized", { status: 401 });
  }

  return Response.json(await refreshStockPrices(db, { mode: "cron" }));
}
