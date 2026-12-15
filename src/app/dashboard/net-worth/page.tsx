"use client";

import { useId, useState, type ReactNode } from "react";
import Link from "next/link";
import { format } from "date-fns";
import { type Prisma } from "@prisma/client";
import { ArrowUpRight, ChartNoAxesColumn, List } from "lucide-react";
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Line,
  XAxis,
  YAxis,
} from "recharts";

import { HoldingIcon } from "~/components/holdings/holding-icon";
import { usePrivacy } from "~/components/privacy";
import { Button } from "~/components/ui/button";
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "~/components/ui/chart";
import { Percentage, RoundedCurrency } from "~/components/ui/number";
import { SidebarTrigger } from "~/components/ui/sidebar";
import { Skeleton } from "~/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "~/components/ui/tabs";
import { APP_CURRENCY } from "~/constants";
import { cn } from "~/lib/utils";
import { api, type RouterOutputs } from "~/trpc/react";
import { formatComparisonMonth } from "~/utils/date";

import FinancialRunway from "../FinancialRunway";
import { NetWorthGoalCard } from "./net-worth-goal-card";

type Overview = RouterOutputs["netWorthOverview"]["get"];
type Range = "6M" | "1Y" | "ALL";
type AllocationType = "asset" | "debt";

const chartConfig = {
  netWorth: { label: "Net worth", color: "var(--chart-3)" },
  totalAssets: { label: "Assets", color: "var(--chart-1)" },
  totalDebts: { label: "Debts", color: "var(--chart-2)" },
} satisfies ChartConfig;

const compactCurrency = new Intl.NumberFormat(undefined, {
  style: "currency",
  currency: APP_CURRENCY,
  notation: "compact",
  maximumFractionDigits: 1,
});

export default function NetWorthPage() {
  const { data, isPending } = api.netWorthOverview.get.useQuery();
  const { data: balances = [] } = api.monthEnd.getBalanceReviews.useQuery();

  return (
    <main className="flex-1 bg-muted/35">
      <div className="mx-auto w-full max-w-[72rem] px-4 pb-8 sm:px-6 lg:px-8">
        <header className="flex min-h-16 items-center gap-2 pr-12 md:pr-0">
          <SidebarTrigger />
          {data?.latestNetWorth && balances.length > 0 && (
            <Link
              href="/dashboard/monthly-update#balances"
              className="ml-auto inline-flex items-center gap-1.5 rounded-md border bg-card px-2.5 py-1.5 text-xs font-medium transition-colors hover:bg-muted"
            >
              {balances.length} {balances.length === 1 ? "balance" : "balances"}{" "}
              to review
              <ArrowUpRight aria-hidden="true" className="size-3.5 shrink-0" />
            </Link>
          )}
        </header>

        <div className="space-y-4 sm:pt-3">
          {isPending ? (
            <PageSkeleton />
          ) : data?.latestNetWorth ? (
            <>
              <NetWorthCard data={data} latest={data.latestNetWorth} />
              <NetWorthGoalCard history={data.netWorthHistory} />
              <FinancialRunway />
              <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
                <AllocationCard data={data} />
                <ChangesCard data={data} />
              </div>
            </>
          ) : (
            <>
              <section className="overflow-hidden rounded-2xl border bg-card">
                <div className="px-4 py-6 sm:px-7">
                  <h1 className="text-sm font-medium text-muted-foreground">
                    Net worth
                  </h1>
                  <p className="mt-4 text-sm text-muted-foreground">
                    {data
                      ? "You don’t have a net worth history yet."
                      : "Couldn’t load your net worth."}
                  </p>
                </div>
                <HoldingsLinks />
              </section>
              {data && <NetWorthGoalCard history={data.netWorthHistory} />}
            </>
          )}
        </div>
      </div>
    </main>
  );
}

function NetWorthCard({
  data,
  latest,
}: {
  data: Overview;
  latest: NonNullable<Overview["latestNetWorth"]>;
}) {
  const { mode } = usePrivacy();
  const fillId = useId();
  const [range, setRange] = useState<Range>("1Y");
  const [showAssets, setShowAssets] = useState(false);
  const [showDebts, setShowDebts] = useState(false);
  const count =
    range === "6M" ? 6 : range === "1Y" ? 12 : data.netWorthHistory.length;
  const visibleHistory = data.netWorthHistory.slice(-count);
  const chartData = visibleHistory.map((item) => ({
    month: format(item.timestamp, "MMM yy"),
    netWorth: item.netValue.toNumber(),
    totalAssets: item.totalAssets.toNumber(),
    totalDebts: item.totalDebts.toNumber(),
  }));

  return (
    <section
      aria-labelledby="net-worth-heading"
      className="min-w-0 overflow-hidden rounded-2xl border bg-card"
    >
      <div className="px-4 pt-5 sm:px-7 sm:pt-6">
        <h1
          id="net-worth-heading"
          className="text-sm font-medium text-muted-foreground"
        >
          Net worth
        </h1>
        <p className="mt-2 break-words text-4xl font-semibold leading-none tracking-tight sm:text-5xl">
          <RoundedCurrency value={latest.netValue} />
        </p>
        {data.previousNetWorth && data.netWorthChange && (
          <p className="mt-3 text-xs text-muted-foreground">
            <span
              className={cn(
                "font-medium",
                data.netWorthChange.gt(0) && "text-financial-positive",
                data.netWorthChange.lt(0) && "text-financial-negative",
              )}
            >
              <RoundedCurrency
                value={data.netWorthChange}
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
              data.previousNetWorth.timestamp,
              latest.timestamp,
            )}
          </p>
        )}
      </div>

      <Tabs defaultValue="CHART" className="mt-5">
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 sm:px-7">
          <div
            role="group"
            aria-label="Net worth history range"
            className="flex rounded-lg bg-muted p-0.5"
          >
            {(["6M", "1Y", "ALL"] as const).map((option) => (
              <Button
                key={option}
                variant="ghost"
                size="sm"
                className={cn(
                  "h-7 px-2.5 text-muted-foreground",
                  range === option &&
                    "bg-background text-foreground shadow-sm hover:bg-background",
                )}
                aria-pressed={range === option}
                onClick={() => setRange(option)}
              >
                {option === "ALL" ? "All" : option}
              </Button>
            ))}
          </div>
          <TabsList aria-label="Net worth history view" className="h-8 p-0.5">
            <TabsTrigger value="CHART" className="h-7 gap-1.5 px-2.5 text-xs">
              <ChartNoAxesColumn aria-hidden="true" className="size-3.5" />
              Chart
            </TabsTrigger>
            <TabsTrigger value="LIST" className="h-7 gap-1.5 px-2.5 text-xs">
              <List aria-hidden="true" className="size-3.5" />
              List
            </TabsTrigger>
          </TabsList>
        </div>

        <TabsContent value="CHART" className="mt-3">
          <ChartContainer
            config={chartConfig}
            className="h-44 w-full min-w-0 px-3 sm:h-60 sm:px-6"
          >
            <ComposedChart
              accessibilityLayer
              data={chartData}
              margin={{ top: 8, right: 12, bottom: 0, left: 0 }}
            >
              <defs>
                <linearGradient id={fillId} x1="0" x2="0" y1="0" y2="1">
                  <stop
                    offset="0%"
                    stopColor="var(--color-netWorth)"
                    stopOpacity={0.14}
                  />
                  <stop
                    offset="100%"
                    stopColor="var(--color-netWorth)"
                    stopOpacity={0.02}
                  />
                </linearGradient>
              </defs>
              <CartesianGrid vertical={false} strokeDasharray="3 4" />
              <XAxis
                dataKey="month"
                tickLine={false}
                axisLine={false}
                tickMargin={8}
                minTickGap={18}
              />
              <YAxis
                domain={["auto", "auto"]}
                tickLine={false}
                axisLine={false}
                tickMargin={8}
                width={mode === "off" ? 62 : 24}
                tickFormatter={(value: number) =>
                  mode === "off" ? compactCurrency.format(value) : "•••"
                }
              />
              <ChartTooltip content={<ChartTooltipContent />} />
              <Area
                dataKey="netWorth"
                type="linear"
                stroke="var(--color-netWorth)"
                strokeWidth={2}
                fill={`url(#${fillId})`}
                baseValue="dataMin"
                dot={chartData.length === 1}
                isAnimationActive={false}
              />
              {showAssets && (
                <Line
                  dataKey="totalAssets"
                  type="linear"
                  stroke="var(--color-totalAssets)"
                  strokeWidth={2}
                  dot={chartData.length === 1}
                  isAnimationActive={false}
                />
              )}
              {showDebts && (
                <Line
                  dataKey="totalDebts"
                  type="linear"
                  stroke="var(--color-totalDebts)"
                  strokeWidth={2}
                  dot={chartData.length === 1}
                  isAnimationActive={false}
                />
              )}
            </ComposedChart>
          </ChartContainer>
          <div
            role="group"
            aria-label="Chart series"
            className="flex flex-wrap gap-2 px-4 pb-4 pt-1 sm:px-7"
          >
            <Button
              variant={showAssets ? "secondary" : "outline"}
              size="sm"
              className="h-7 shadow-none"
              aria-pressed={showAssets}
              onClick={() => setShowAssets((value) => !value)}
            >
              <span className="size-1.5 rounded-full bg-[var(--chart-1)]" />
              Assets
            </Button>
            <Button
              variant={showDebts ? "secondary" : "outline"}
              size="sm"
              className="h-7 shadow-none"
              aria-pressed={showDebts}
              onClick={() => setShowDebts((value) => !value)}
            >
              <span className="size-1.5 rounded-full bg-[var(--chart-2)]" />
              Debts
            </Button>
          </div>
        </TabsContent>
        <TabsContent value="LIST" className="mt-4">
          <HistoryList data={visibleHistory.toReversed()} />
        </TabsContent>
      </Tabs>

      <HoldingsLinks latest={latest} />
    </section>
  );
}

function HoldingsLinks({ latest }: { latest?: Overview["latestNetWorth"] }) {
  return (
    <div className="grid grid-cols-2 divide-x border-t bg-muted/25">
      <SnapshotLink
        href="/dashboard/assets"
        label="Assets"
        value={latest?.totalAssets}
      />
      <SnapshotLink
        href="/dashboard/debts"
        label="Debts"
        value={latest?.totalDebts}
      />
    </div>
  );
}

function SnapshotLink({
  label,
  value,
  href,
}: {
  label: string;
  value?: Prisma.Decimal;
  href: string;
}) {
  return (
    <Link
      href={href}
      className="group min-w-0 px-3 py-3.5 transition-colors hover:bg-muted focus-visible:outline focus-visible:-outline-offset-2 focus-visible:outline-ring sm:px-7"
    >
      <span className="flex items-center gap-1 text-xs text-muted-foreground">
        {label}
        <ArrowUpRight aria-hidden="true" className="size-3 shrink-0" />
      </span>
      {value && (
        <RoundedCurrency
          value={value}
          className="mt-0.5 block break-words text-sm font-medium"
        />
      )}
    </Link>
  );
}

function HistoryList({ data }: { data: Overview["netWorthHistory"] }) {
  return (
    <ul className="divide-y border-t">
      {data.map((snapshot, index) => {
        const previous = data[index + 1];
        const change = previous
          ? snapshot.netValue.minus(previous.netValue)
          : undefined;

        return (
          <li
            key={snapshot.id}
            className={cn(
              "grid grid-cols-3 items-center gap-x-3 gap-y-2 px-4 py-3 sm:grid-cols-[minmax(7rem,1fr)_repeat(4,minmax(0,1fr))] sm:px-7",
              index === 0 && "bg-muted/25",
            )}
          >
            <p className="col-span-2 text-sm font-medium sm:col-span-1">
              {format(snapshot.timestamp, "MMM yyyy")}
            </p>
            <p className="min-w-0 break-words text-right text-sm font-medium sm:order-last">
              <RoundedCurrency value={snapshot.netValue} />
            </p>
            <HistoryMetric
              label="Assets"
              value={<RoundedCurrency value={snapshot.totalAssets} />}
            />
            <HistoryMetric
              label="Debts"
              value={<RoundedCurrency value={snapshot.totalDebts} />}
            />
            <HistoryMetric
              label="Change"
              value={
                change ? (
                  <RoundedCurrency
                    value={change}
                    options={{ signDisplay: "exceptZero" }}
                    className={cn(
                      change.gt(0) && "text-financial-positive",
                      change.lt(0) && "text-financial-negative",
                    )}
                  />
                ) : (
                  "–"
                )
              }
            />
          </li>
        );
      })}
    </ul>
  );
}

function HistoryMetric({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="min-w-0">
      <p className="text-[11px] text-muted-foreground">{label}</p>
      <div className="mt-0.5 break-words text-sm">{value}</div>
    </div>
  );
}

function AllocationCard({ data }: { data: Overview }) {
  const [type, setType] = useState<AllocationType>("asset");
  const items = type === "asset" ? data.assetByCategory : data.debtByCategory;

  return (
    <section
      aria-labelledby="net-worth-allocation-heading"
      className="min-w-0 rounded-2xl border bg-card"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b px-4 py-3.5 sm:px-5">
        <h2 id="net-worth-allocation-heading" className="text-sm font-semibold">
          Allocation
        </h2>
        <div
          role="group"
          aria-label="Allocation type"
          className="flex rounded-lg bg-muted p-0.5"
        >
          {(["asset", "debt"] as const).map((option) => (
            <Button
              key={option}
              variant="ghost"
              size="sm"
              className={cn(
                "h-7 px-2.5 text-muted-foreground",
                type === option &&
                  "bg-background text-foreground shadow-sm hover:bg-background",
              )}
              aria-pressed={type === option}
              onClick={() => setType(option)}
            >
              {option === "asset" ? "Assets" : "Debts"}
            </Button>
          ))}
        </div>
      </div>
      {items.length ? (
        <ul className="divide-y">
          {items.map((item) => {
            const barWidth = Math.max(
              0,
              Math.min(100, item.percentage.times(100).toNumber()),
            );
            return (
              <li
                key={item.category}
                className="grid grid-cols-[auto_minmax(0,1fr)_minmax(0,auto)] items-center gap-3 px-4 py-3 sm:px-5"
              >
                <HoldingIcon category={item.category} type={type} neutral />
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">
                    {item.category}
                  </p>
                  <div
                    aria-hidden="true"
                    className="mt-1.5 h-1 max-w-xs overflow-hidden rounded-full bg-muted"
                  >
                    <div
                      className="h-full rounded-full bg-muted-foreground/60"
                      style={{ width: `${barWidth}%` }}
                    />
                  </div>
                </div>
                <div className="max-w-32 break-words text-right sm:max-w-52">
                  <RoundedCurrency
                    value={item.value}
                    className="block text-sm font-medium"
                  />
                  <Percentage
                    value={item.percentage}
                    className="block text-xs text-muted-foreground"
                  />
                </div>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="px-4 py-8 text-center text-sm text-muted-foreground">
          No {type}s in this snapshot
        </p>
      )}
    </section>
  );
}

function ChangesCard({ data }: { data: Overview }) {
  return (
    <section
      aria-labelledby="net-worth-changes-heading"
      className="min-w-0 rounded-2xl border bg-card"
    >
      <div className="border-b px-4 py-3.5 sm:px-5">
        <h2 id="net-worth-changes-heading" className="text-sm font-semibold">
          What changed
        </h2>
        {data.previousNetWorth && (
          <p className="mt-0.5 text-xs text-muted-foreground">
            Since {format(data.previousNetWorth.timestamp, "d MMM yyyy")}
          </p>
        )}
      </div>
      {data.holdingChanges.length ? (
        <ul className="divide-y">
          {data.holdingChanges.map((item) => (
            <li key={`${item.kind}-${item.id}`}>
              <Link
                href={`/dashboard/${item.kind === "asset" ? "assets" : "debts"}/${item.id}`}
                className="flex min-w-0 items-center gap-3 px-4 py-3 transition-colors hover:bg-muted/40 focus-visible:outline focus-visible:-outline-offset-2 focus-visible:outline-ring sm:px-5"
              >
                <HoldingIcon
                  brandId={item.brandId}
                  category={item.category}
                  type={item.kind}
                  neutral
                />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium">
                    {item.name}
                  </span>
                  <span className="block truncate text-xs text-muted-foreground">
                    {item.category}
                  </span>
                </span>
                <RoundedCurrency
                  value={item.change}
                  options={{ signDisplay: "exceptZero" }}
                  className={cn(
                    "max-w-[45%] shrink-0 break-words text-right text-sm font-medium",
                    item.change.gt(0)
                      ? "text-financial-positive"
                      : "text-financial-negative",
                  )}
                />
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="px-4 py-8 text-center text-sm text-muted-foreground">
          {data.previousNetWorth
            ? "No holding changes to show."
            : "A comparison appears after your next snapshot."}
        </p>
      )}
    </section>
  );
}

function PageSkeleton() {
  return (
    <div role="status" aria-label="Loading net worth" className="space-y-4">
      <Skeleton className="h-[26rem] rounded-2xl" />
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
        <Skeleton className="h-56 rounded-2xl" />
        <Skeleton className="h-56 rounded-2xl" />
      </div>
    </div>
  );
}
