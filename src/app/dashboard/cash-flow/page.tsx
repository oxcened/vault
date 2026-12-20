"use client";

import { useId, useState } from "react";
import Link from "next/link";
import {
  endOfDay,
  endOfMonth,
  format,
  startOfDay,
  startOfMonth,
} from "date-fns";
import { type Prisma } from "@prisma/client";
import type { DateRange } from "react-day-picker";
import { ArrowUpRight, ChartNoAxesColumn, List } from "lucide-react";
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceLine,
  XAxis,
  YAxis,
} from "recharts";

import { usePrivacy } from "~/components/privacy";
import { CsvExportDialog } from "~/components/csv-export-dialog";
import { TransactionDatePicker } from "~/components/transactionTable/transaction-date-picker";
import { TransactionIcon } from "~/components/transactionTable/transaction-icon";
import { Button } from "~/components/ui/button";
import {
  type ChartConfig,
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
} from "~/components/ui/chart";
import { Percentage, RoundedCurrency } from "~/components/ui/number";
import { SidebarTrigger } from "~/components/ui/sidebar";
import { Skeleton } from "~/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "~/components/ui/tabs";
import { APP_CURRENCY } from "~/constants";
import { cn } from "~/lib/utils";
import { api, type RouterOutputs } from "~/trpc/react";
import { formatComparisonMonth } from "~/utils/date";

type Overview = RouterOutputs["cashFlow"]["getMonthlyCashFlow"];
type Range = "6M" | "1Y" | "ALL";
type CategoryType = "INCOME" | "EXPENSE";
type CategoryRange = { from: Date; to: Date };

const chartConfig = {
  cashFlow: { label: "Net cash flow", color: "var(--chart-3)" },
  income: { label: "Income", color: "var(--chart-1)" },
  expenses: { label: "Expenses", color: "var(--chart-2)" },
} satisfies ChartConfig;

const compactCurrency = new Intl.NumberFormat(undefined, {
  style: "currency",
  currency: APP_CURRENCY,
  notation: "compact",
  maximumFractionDigits: 1,
});

export default function CashFlowPage() {
  const [categoryRange, setCategoryRange] = useState<CategoryRange>(() => {
    const now = new Date();
    return { from: startOfMonth(now), to: endOfMonth(now) };
  });
  const { data, isPending, isPlaceholderData } =
    api.cashFlow.getMonthlyCashFlow.useQuery(
      { categoryRange },
      { placeholderData: (previousData) => previousData },
    );

  const handleCategoryRangeChange = (range: DateRange | undefined) => {
    if (!range?.from || !range.to) return;
    setCategoryRange({
      from: startOfDay(new Date(range.from)),
      to: endOfDay(new Date(range.to)),
    });
  };

  return (
    <main className="flex-1 bg-muted/35">
      <div className="mx-auto w-full max-w-[72rem] px-4 pb-8 sm:px-6 lg:px-8">
        <header className="flex min-h-16 items-center">
          <SidebarTrigger />
        </header>

        <div className="space-y-4 sm:pt-3">
          {isPending ? (
            <PageSkeleton />
          ) : data?.latestCashFlow ? (
            <CashFlowCard data={data} latest={data.latestCashFlow} />
          ) : (
            <section className="rounded-2xl border bg-card px-4 py-6 sm:px-7">
              <h1 className="text-sm font-medium text-muted-foreground">
                Cash flow
              </h1>
              <p className="mt-4 text-sm text-muted-foreground">
                {data
                  ? "You don’t have a cash flow history yet."
                  : "Couldn’t load your cash flow."}
              </p>
            </section>
          )}
          {data && (
            <CategoryCard
              categories={data.cashFlowByCategory}
              range={categoryRange}
              onRangeChange={handleCategoryRangeChange}
              isPending={isPlaceholderData}
            />
          )}
        </div>
      </div>
    </main>
  );
}

function CashFlowCard({
  data,
  latest,
}: {
  data: Overview;
  latest: NonNullable<Overview["latestCashFlow"]>;
}) {
  const { mode } = usePrivacy();
  const fillId = useId();
  const [range, setRange] = useState<Range>("1Y");
  const [showIncome, setShowIncome] = useState(false);
  const [showExpenses, setShowExpenses] = useState(false);
  const count =
    range === "6M" ? 6 : range === "1Y" ? 12 : data.cashFlowByMonth.length;
  const visibleHistory = data.cashFlowByMonth.slice(-count);
  const chartData = visibleHistory.map((item) => ({
    month: format(item.timestamp, "MMM yy"),
    cashFlow: item.netFlow.toNumber(),
    income: item.income.toNumber(),
    expenses: item.expenses.toNumber(),
  }));
  const savingRate = latest.income.eq(0)
    ? undefined
    : latest.netFlow.div(latest.income);

  return (
    <section
      aria-labelledby="cash-flow-heading"
      className="min-w-0 overflow-hidden rounded-2xl border bg-card"
    >
      <div className="px-4 pt-5 sm:px-7 sm:pt-6">
        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
          <h1
            id="cash-flow-heading"
            className="text-sm font-medium text-muted-foreground"
          >
            Cash flow
          </h1>
          <p className="text-xs text-muted-foreground">
            {format(latest.timestamp, "MMMM yyyy")}
          </p>
        </div>
        <p className="mt-2 break-words text-4xl font-semibold leading-none tracking-tight sm:text-5xl">
          <RoundedCurrency value={latest.netFlow} />
        </p>
        {data.previousCashFlow && data.cashFlowChange && (
          <p className="mt-3 text-xs text-muted-foreground">
            <span
              className={cn(
                "font-medium",
                data.cashFlowChange.gt(0) && "text-financial-positive",
                data.cashFlowChange.lt(0) && "text-financial-negative",
              )}
            >
              <RoundedCurrency
                value={data.cashFlowChange}
                options={{ signDisplay: "exceptZero" }}
              />
              {data.cashFlowTrend && (
                <>
                  {" ("}
                  <Percentage
                    value={data.cashFlowTrend}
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
              data.previousCashFlow.timestamp,
              latest.timestamp,
            )}
          </p>
        )}
      </div>

      <Tabs defaultValue="CHART" className="mt-5">
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 sm:px-7">
          <div
            role="group"
            aria-label="Cash flow history range"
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
          <TabsList aria-label="Cash flow history view" className="h-8 p-0.5">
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
                    stopColor="var(--color-cashFlow)"
                    stopOpacity={0.14}
                  />
                  <stop
                    offset="100%"
                    stopColor="var(--color-cashFlow)"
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
                tickLine={false}
                axisLine={false}
                tickMargin={8}
                width={mode === "off" ? 62 : 24}
                tickFormatter={(value: number) =>
                  mode === "off" ? compactCurrency.format(value) : "•••"
                }
              />
              <ReferenceLine y={0} stroke="hsl(var(--border))" />
              <ChartTooltip content={<ChartTooltipContent />} />
              <Area
                dataKey="cashFlow"
                type="linear"
                stroke="var(--color-cashFlow)"
                strokeWidth={2}
                fill={`url(#${fillId})`}
                baseValue={0}
                dot={chartData.length === 1}
                isAnimationActive={false}
              />
              {showIncome && (
                <Line
                  dataKey="income"
                  type="linear"
                  stroke="var(--color-income)"
                  strokeWidth={2}
                  dot={chartData.length === 1}
                  isAnimationActive={false}
                />
              )}
              {showExpenses && (
                <Line
                  dataKey="expenses"
                  type="linear"
                  stroke="var(--color-expenses)"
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
              variant={showIncome ? "secondary" : "outline"}
              size="sm"
              className="h-7 shadow-none"
              aria-pressed={showIncome}
              onClick={() => setShowIncome((value) => !value)}
            >
              <span className="size-1.5 rounded-full bg-[var(--chart-1)]" />
              Income
            </Button>
            <Button
              variant={showExpenses ? "secondary" : "outline"}
              size="sm"
              className="h-7 shadow-none"
              aria-pressed={showExpenses}
              onClick={() => setShowExpenses((value) => !value)}
            >
              <span className="size-1.5 rounded-full bg-[var(--chart-2)]" />
              Expenses
            </Button>
          </div>
        </TabsContent>
        <TabsContent value="LIST" className="mt-4">
          <CashFlowHistoryList data={visibleHistory.toReversed()} />
        </TabsContent>
      </Tabs>

      <div className="grid grid-cols-3 divide-x border-t bg-muted/25">
        <MetricLink
          label="Income"
          value={latest.income}
          type="INCOME"
          month={latest.timestamp}
        />
        <MetricLink
          label="Expenses"
          value={latest.expenses}
          type="EXPENSE"
          month={latest.timestamp}
        />
        <div className="min-w-0 px-3 py-3.5 sm:px-7">
          <p className="text-xs text-muted-foreground">Saving rate</p>
          <p className="mt-0.5 break-words text-sm font-medium">
            {savingRate ? <Percentage value={savingRate} sensitive /> : "–"}
          </p>
        </div>
      </div>
    </section>
  );
}

function MetricLink({
  label,
  value,
  type,
  month,
}: {
  label: string;
  value: Prisma.Decimal;
  type: CategoryType;
  month: Date;
}) {
  return (
    <Link
      href={`/dashboard/transactions?type=${type}&month=${format(month, "yyyy-MM")}`}
      className="group min-w-0 px-3 py-3.5 transition-colors hover:bg-muted focus-visible:outline focus-visible:-outline-offset-2 focus-visible:outline-ring sm:px-7"
    >
      <span className="flex items-center gap-1 text-xs text-muted-foreground">
        {label}
        <ArrowUpRight aria-hidden="true" className="size-3 shrink-0" />
      </span>
      <RoundedCurrency
        value={value}
        className="mt-0.5 block break-words text-sm font-medium"
      />
    </Link>
  );
}

function CashFlowHistoryList({ data }: { data: Overview["cashFlowByMonth"] }) {
  return (
    <ul className="divide-y border-t">
      {data.map((snapshot, index) => {
        const savingRate = snapshot.income.eq(0)
          ? undefined
          : snapshot.netFlow.div(snapshot.income);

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
              <RoundedCurrency
                value={snapshot.netFlow}
                className={cn(
                  snapshot.netFlow.gt(0) && "text-financial-positive",
                  snapshot.netFlow.lt(0) && "text-financial-negative",
                )}
              />
            </p>
            <CashFlowHistoryMetric
              label="Income"
              value={<RoundedCurrency value={snapshot.income} />}
            />
            <CashFlowHistoryMetric
              label="Expenses"
              value={<RoundedCurrency value={snapshot.expenses} />}
            />
            <CashFlowHistoryMetric
              label="Saving rate"
              value={
                savingRate ? <Percentage value={savingRate} sensitive /> : "–"
              }
            />
          </li>
        );
      })}
    </ul>
  );
}

function CashFlowHistoryMetric({
  label,
  value,
}: {
  label: string;
  value: React.ReactNode;
}) {
  return (
    <div className="min-w-0">
      <p className="text-[11px] text-muted-foreground">{label}</p>
      <div className="mt-0.5 break-words text-sm">{value}</div>
    </div>
  );
}

function CategoryCard({
  categories,
  range,
  onRangeChange,
  isPending,
}: {
  categories: Overview["cashFlowByCategory"];
  range: CategoryRange;
  onRangeChange: (range: DateRange | undefined) => void;
  isPending: boolean;
}) {
  const [type, setType] = useState<CategoryType>("EXPENSE");
  const amountKey = type === "INCOME" ? "income" : "expenses";
  const items = categories.filter((item) => item[amountKey].gt(0));
  const total = items.reduce(
    (sum, item) => sum + item[amountKey].toNumber(),
    0,
  );

  return (
    <section
      aria-labelledby="cash-flow-category-heading"
      className="min-w-0 rounded-2xl border bg-card"
    >
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 border-b px-4 py-3.5 sm:flex sm:flex-wrap sm:px-7">
        <div className="min-w-0 flex-1">
          <h2 id="cash-flow-category-heading" className="text-sm font-semibold">
            By category
          </h2>
          {!isPending && (
            <p className="mt-0.5 text-xs text-muted-foreground">
              <RoundedCurrency value={total} /> total {amountKey}
            </p>
          )}
        </div>
        <div className="col-span-2 row-start-2 flex flex-wrap gap-2">
          <TransactionDatePicker
            mode="range"
            applyRange
            aria-label="Category date range"
            calendarLabel="Category date range calendar"
            value={range}
            disabledDates={{ after: endOfMonth(new Date()) }}
            className="h-8 w-auto min-w-0 max-w-full flex-auto gap-2 shadow-none sm:flex-none"
            onChange={onRangeChange}
          />
          <div
            role="group"
            aria-label="Category type"
            className="flex rounded-lg bg-muted p-0.5"
          >
            {(["EXPENSE", "INCOME"] as const).map((option) => (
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
                {option === "EXPENSE" ? "Expenses" : "Income"}
              </Button>
            ))}
          </div>
        </div>
        <CsvExportDialog
          title="Export category totals"
          description="Choose a date range for income and expense totals, or leave both dates blank to include all history."
          endpoint="/api/cash-flow/categories/export"
          errorMessage="Could not export category totals. Try again."
          triggerClassName="col-start-2 row-start-1 h-8 shadow-none"
        />
      </div>

      {isPending ? (
        <div
          role="status"
          aria-label="Loading categories"
          className="space-y-3 px-4 py-4 sm:px-7"
        >
          <Skeleton className="h-8 w-full" />
          <Skeleton className="h-8 w-full" />
        </div>
      ) : items.length ? (
        <ul className="divide-y">
          {items.map((item) => {
            const share = item[amountKey].toNumber() / total;
            return (
              <li key={item.categoryId}>
                <Link
                  href={{
                    pathname: "/dashboard/transactions",
                    query: {
                      type,
                      categoryId: item.categoryId,
                      from: format(range.from, "yyyy-MM-dd"),
                      to: format(range.to, "yyyy-MM-dd"),
                    },
                  }}
                  className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 px-4 py-3 transition-colors hover:bg-muted/40 focus-visible:outline focus-visible:-outline-offset-2 focus-visible:outline-ring sm:px-7"
                >
                  <TransactionIcon
                    category={item.category}
                    type={type}
                    size="sm"
                    neutral
                  />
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
                        style={{ width: `${share * 100}%` }}
                      />
                    </div>
                  </div>
                  <div className="text-right">
                    <RoundedCurrency
                      value={item[amountKey]}
                      className="block text-sm font-medium"
                    />
                    <Percentage
                      value={share}
                      className="block text-xs text-muted-foreground"
                    />
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="px-4 py-8 text-center text-sm text-muted-foreground">
          No {amountKey} in this date range
        </p>
      )}
    </section>
  );
}

function PageSkeleton() {
  return (
    <div role="status" aria-label="Loading cash flow" className="space-y-4">
      <Skeleton className="h-[26rem] rounded-2xl" />
      <Skeleton className="h-56 rounded-2xl" />
    </div>
  );
}
