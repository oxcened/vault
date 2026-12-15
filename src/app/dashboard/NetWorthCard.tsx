"use client";

import { format } from "date-fns";
import { formatComparisonMonth } from "~/utils/date";
import { ArrowUpRight } from "lucide-react";
import Link from "next/link";
import { Area, AreaChart, CartesianGrid, XAxis, YAxis } from "recharts";
import { useId } from "react";

import { usePrivacy } from "~/components/privacy";
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "~/components/ui/chart";
import { Percentage, RoundedCurrency } from "~/components/ui/number";
import { APP_CURRENCY } from "~/constants";
import { cn } from "~/lib/utils";
import { api } from "~/trpc/react";

import { averageMonthlyGain } from "./net-worth/goal-projection";

const chartConfig = {
  value: { label: "Net worth", color: "var(--chart-1)" },
} satisfies ChartConfig;

const compactCurrency = new Intl.NumberFormat(undefined, {
  style: "currency",
  currency: APP_CURRENCY,
  notation: "compact",
  maximumFractionDigits: 1,
});

export function NetWorthCard() {
  const { data } = api.dashboard.getSummary.useQuery();
  const { mode } = usePrivacy();
  const fillId = useId();

  if (!data) return null;

  const snapshot = data.netWorth;
  const change = data.netWorthChange;
  const monthlyGain = averageMonthlyGain(
    data.netWorthHistory.map(({ timestamp, value }) => ({
      timestamp,
      netValue: value,
    })),
  );
  const history = data.netWorthHistory
    .slice(-6)
    .map(({ timestamp, value }) => ({
      month: timestamp.getTime(),
      value: value.toNumber(),
    }));

  return (
    <section
      aria-labelledby="net-worth-overview-heading"
      className="min-w-0 overflow-hidden rounded-2xl border bg-card"
    >
      <div className="px-4 pt-5 sm:px-7 sm:pt-6">
        <div className="flex items-center justify-between gap-3">
          <h2
            id="net-worth-overview-heading"
            className="text-sm font-medium text-muted-foreground"
          >
            Net worth
          </h2>
          <Link
            href="/dashboard/net-worth"
            className="inline-flex shrink-0 items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors hover:bg-muted"
          >
            Details
            <ArrowUpRight aria-hidden="true" className="size-3.5" />
          </Link>
        </div>
        {snapshot && (
          <>
            <p className="mt-2 break-words text-4xl font-semibold leading-none tracking-tight sm:text-5xl">
              <RoundedCurrency value={snapshot.netValue} />
            </p>
            {change && data.previousNetWorthTimestamp && (
              <p className="mt-3 text-xs text-muted-foreground">
                <span
                  className={cn(
                    "font-medium",
                    change.gt(0) && "text-financial-positive",
                    change.lt(0) && "text-financial-negative",
                  )}
                >
                  <RoundedCurrency
                    value={change}
                    options={{ signDisplay: "exceptZero" }}
                  />
                  {data.netWorthTrend && (
                    <>
                      {" ("}
                      <Percentage
                        value={data.netWorthTrend}
                        options={{
                          signDisplay: "exceptZero",
                          maximumFractionDigits: 1,
                        }}
                        sensitive
                      />
                      {")"}
                    </>
                  )}
                </span>{" "}
                vs{" "}
                {formatComparisonMonth(
                  data.previousNetWorthTimestamp,
                  snapshot.timestamp,
                )}
              </p>
            )}
          </>
        )}
      </div>

      {history.length > 1 ? (
        <ChartContainer
          config={chartConfig}
          className="mt-5 h-44 w-full min-w-0 px-3 sm:h-60 sm:px-6"
        >
          <AreaChart
            accessibilityLayer
            data={history}
            margin={{ top: 8, right: 12, bottom: 0, left: 0 }}
          >
            <defs>
              <linearGradient id={fillId} x1="0" x2="0" y1="0" y2="1">
                <stop
                  offset="0%"
                  stopColor="var(--color-value)"
                  stopOpacity={0.19}
                />
                <stop
                  offset="100%"
                  stopColor="var(--color-value)"
                  stopOpacity={0.01}
                />
              </linearGradient>
            </defs>
            <CartesianGrid vertical={false} strokeDasharray="3 4" />
            <XAxis
              dataKey="month"
              type="number"
              domain={["dataMin", "dataMax"]}
              ticks={history.map(({ month }) => month)}
              tickFormatter={(month: number) => format(month, "MMM")}
              tickMargin={8}
              minTickGap={18}
              axisLine={false}
              tickLine={false}
            />
            <YAxis
              domain={["auto", "auto"]}
              tickCount={4}
              width={mode === "off" ? 57 : 24}
              tickMargin={8}
              axisLine={false}
              tickLine={false}
              tickFormatter={(value: number) =>
                mode === "off" ? compactCurrency.format(value) : "•••"
              }
            />
            <ChartTooltip
              content={
                <ChartTooltipContent
                  labelFormatter={(_, payload) => {
                    const point: unknown = payload[0]?.payload;
                    if (
                      typeof point === "object" &&
                      point !== null &&
                      "month" in point &&
                      typeof point.month === "number"
                    ) {
                      return format(point.month, "MMM yyyy");
                    }
                    return null;
                  }}
                />
              }
            />
            <Area
              type="linear"
              dataKey="value"
              stroke="var(--color-value)"
              strokeWidth={2}
              fill={`url(#${fillId})`}
              isAnimationActive={false}
            />
          </AreaChart>
        </ChartContainer>
      ) : (
        <p className="px-4 pb-6 pt-5 text-sm text-muted-foreground sm:px-7">
          {snapshot
            ? "Net worth history appears after your next snapshot."
            : "Add an asset or debt to start tracking your net worth."}
        </p>
      )}

      {snapshot && (
        <dl
          className={cn(
            "grid grid-cols-2 divide-x border-t bg-muted/25",
            monthlyGain && "sm:grid-cols-3",
          )}
        >
          <div className="min-w-0 px-4 py-3.5 sm:px-7">
            <dt className="text-xs text-muted-foreground">Assets</dt>
            <dd className="mt-0.5 break-words text-sm font-medium">
              <RoundedCurrency value={snapshot.totalAssets} />
            </dd>
          </div>
          <div className="min-w-0 px-4 py-3.5 sm:px-7">
            <dt className="text-xs text-muted-foreground">Debts</dt>
            <dd className="mt-0.5 break-words text-sm font-medium">
              <RoundedCurrency value={snapshot.totalDebts} />
            </dd>
          </div>
          {monthlyGain && (
            <div className="col-span-2 flex min-w-0 flex-wrap items-baseline justify-between gap-x-3 gap-y-1 border-t px-4 py-3.5 max-sm:border-l-0 sm:col-span-1 sm:block sm:border-t-0 sm:px-7">
              <dt className="text-xs text-muted-foreground">
                Avg. monthly gain
              </dt>
              <dd
                className={cn(
                  "mt-0.5 break-words text-sm font-medium",
                  monthlyGain.gt(0) && "text-financial-positive",
                  monthlyGain.lt(0) && "text-financial-negative",
                )}
              >
                <RoundedCurrency
                  value={monthlyGain}
                  options={{ signDisplay: "exceptZero" }}
                />
              </dd>
            </div>
          )}
        </dl>
      )}
    </section>
  );
}
