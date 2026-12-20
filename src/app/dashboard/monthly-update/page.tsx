"use client";

import Link from "next/link";
import { useState } from "react";
import { subMonths } from "date-fns";
import {
  ArrowUpRight,
  Check,
  Copy,
  Loader2,
  RotateCcw,
  Save,
} from "lucide-react";
import { toast } from "sonner";

import { HoldingIcon } from "~/components/holdings/holding-icon";
import { AmountInput } from "~/components/ui/amount-input";
import { Button } from "~/components/ui/button";
import { MonthPicker } from "~/components/ui/month-picker";
import { Currency, Number as FormattedNumber } from "~/components/ui/number";
import { SidebarTrigger } from "~/components/ui/sidebar";
import { Skeleton } from "~/components/ui/skeleton";
import { cn } from "~/lib/utils";
import { api, type RouterOutputs } from "~/trpc/react";
import { formatDate, toMonthTimestamp } from "~/utils/date";

type UpdateData = RouterOutputs["monthEnd"]["get"];

const isValidValue = (value: string | undefined) => {
  const parsed = globalThis.Number(value);
  return value !== undefined && Number.isFinite(parsed) && parsed > 0;
};

export default function MonthEndPage() {
  const latestClosableMonth = toMonthTimestamp(subMonths(new Date(), 1));
  const [month, setMonth] = useState(latestClosableMonth);
  const { data, isPending } = api.monthEnd.get.useQuery({ month });

  return (
    <main className="flex-1 bg-muted/35">
      <div className="mx-auto w-full max-w-4xl px-4 pb-8 sm:px-6">
        <header className="flex min-h-16 items-center gap-2 pr-12 md:gap-3 md:pr-0">
          <SidebarTrigger />
          <h1 className="sr-only">Monthly update</h1>
        </header>
        <div className="space-y-4 pt-1 sm:space-y-5 sm:pt-3">
          <BalanceReviews />

          <section
            aria-labelledby="market-data-heading"
            className="overflow-hidden rounded-2xl border bg-card"
          >
            <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b px-4 py-3.5 sm:px-5">
              <h2 id="market-data-heading" className="font-semibold">
                Market data
              </h2>
              <MonthPicker
                value={month}
                maxMonth={latestClosableMonth}
                className="w-auto shadow-none"
                onChange={setMonth}
              />
            </div>
            {isPending ? (
              <div
                role="status"
                aria-label="Loading market data"
                className="space-y-3 px-4 py-5 sm:px-5"
              >
                <Skeleton className="h-5 w-28" />
                <Skeleton className="h-12 w-full" />
                <Skeleton className="h-12 w-full" />
              </div>
            ) : data ? (
              <UpdateForm key={month.toISOString()} month={month} data={data} />
            ) : (
              <p
                role="alert"
                className="px-4 py-4 text-sm text-muted-foreground sm:px-5"
              >
                Couldn’t load market data.
              </p>
            )}
          </section>
        </div>
      </div>
    </main>
  );
}

function BalanceReviews() {
  const {
    data: balances = [],
    isPending,
    isError,
  } = api.monthEnd.getBalanceReviews.useQuery(undefined, {
    refetchOnMount: "always",
  });
  const utils = api.useUtils();
  const confirmBalance = api.monthEnd.confirmBalance.useMutation({
    onSuccess: async () => {
      await utils.monthEnd.getBalanceReviews.invalidate();
      toast.success("Balance confirmed for this month.");
    },
    onError: (error) => toast.error(error.message),
  });

  return (
    <section
      id="balances"
      aria-labelledby="balance-reviews-heading"
      className="scroll-mt-4 overflow-hidden rounded-2xl border bg-card"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 border-b px-4 py-3.5 sm:px-5">
        <h2 id="balance-reviews-heading" className="font-semibold">
          Balances
        </h2>
        <span className="text-xs text-muted-foreground">Current month</span>
      </div>
      {isPending ? (
        <div className="px-4 py-3 sm:px-5">
          <Skeleton className="h-10 w-full" />
        </div>
      ) : balances.length ? (
        <ul className="divide-y">
          {balances.map((balance) => (
            <li
              key={`${balance.kind}-${balance.id}`}
              className="flex items-center gap-2 pr-4 sm:pr-5"
            >
              <Link
                href={`/dashboard/${balance.kind === "asset" ? "assets" : "debts"}/${balance.id}`}
                className="flex min-w-0 flex-1 items-center gap-3 px-4 py-3 transition-colors hover:bg-muted/40 focus-visible:outline focus-visible:-outline-offset-2 focus-visible:outline-ring sm:px-5"
              >
                <HoldingIcon
                  brandId={balance.brandId}
                  category={balance.category}
                  type={balance.kind}
                  neutral
                />
                <span className="grid min-w-0 flex-1 gap-y-0.5 sm:grid-cols-[minmax(0,1fr)_auto] sm:gap-x-3">
                  <span className="block truncate text-sm font-medium">
                    {balance.name}
                  </span>
                  {balance.amount !== undefined && balance.currency && (
                    <Currency
                      value={balance.amount}
                      options={{ currency: balance.currency }}
                      className="text-sm font-semibold [overflow-wrap:anywhere] sm:col-start-2 sm:row-span-2 sm:row-start-1 sm:self-center"
                    />
                  )}
                  <span className="block text-xs text-muted-foreground">
                    Balance from{" "}
                    {formatDate({
                      date: balance.timestamp,
                      options: {
                        month: "short",
                        year: "numeric",
                        timeZone: "UTC",
                      },
                    })}
                  </span>
                </span>
                <ArrowUpRight
                  aria-hidden="true"
                  className="hidden size-4 shrink-0 text-muted-foreground sm:block"
                />
              </Link>
              <Button
                variant="outline"
                size="sm"
                className="shrink-0 shadow-none"
                aria-label={`Still correct: ${balance.name}`}
                disabled={confirmBalance.isPending}
                onClick={() =>
                  confirmBalance.mutate({ id: balance.id, kind: balance.kind })
                }
              >
                Still correct
              </Button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="flex items-center gap-2 px-4 py-3.5 text-sm text-muted-foreground sm:px-5">
          {!isError && (
            <Check
              aria-hidden="true"
              className="size-4 text-financial-positive"
            />
          )}
          {isError
            ? "Couldn’t load balances to review."
            : "No balances to review."}
        </p>
      )}
    </section>
  );
}

type MarketValue = {
  key: string;
  title: string;
  description?: string;
  currentValue: string;
  previousValue: UpdateData["stockPrices"][number]["previousValue"];
  isClosing: boolean;
  currency?: string;
};

const marketColumns =
  "md:grid-cols-[minmax(0,1.1fr)_minmax(0,0.65fr)_minmax(0,1fr)]";

function UpdateForm({ month, data }: { month: Date; data: UpdateData }) {
  const utils = api.useUtils();
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const monthLabel = formatDate({
    date: month,
    options: { month: "long", year: "numeric", timeZone: "UTC" },
  });

  const stocks = data.stockPrices.map((item) => ({
    ...item,
    key: `stock:${item.tickerId}`,
    title: item.ticker,
    description: `${item.name} · ${item.exchange}`,
    currentValue: item.currentValue?.toString() ?? "",
  }));
  const rates = data.exchangeRates.map((item) => ({
    ...item,
    key: `rate:${item.baseCurrency}:${item.quoteCurrency}`,
    title: `${item.baseCurrency} → ${item.quoteCurrency}`,
    currentValue: item.currentValue?.toString() ?? "",
    currency: item.quoteCurrency,
  }));
  const groups: { title: string; columnLabel: string; rows: MarketValue[] }[] =
    [
      { title: "Stock prices", columnLabel: "Security", rows: stocks },
      { title: "Exchange rates", columnLabel: "Currency pair", rows: rates },
    ].filter(({ rows }) => rows.length > 0);
  const rows = [...stocks, ...rates];

  const getValue = (row: MarketValue) => drafts[row.key] ?? row.currentValue;
  const isReady = (row: MarketValue) =>
    (row.isClosing || drafts[row.key] !== undefined) &&
    isValidValue(getValue(row));
  const readyCount = rows.filter(isReady).length;
  const hasChanges = rows.some(
    (row) =>
      isReady(row) &&
      (!row.isClosing || Number(getValue(row)) !== Number(row.currentValue)),
  );
  const allReady = readyCount === rows.length;
  const allSaved = allReady && !hasChanges;

  const save = api.monthEnd.save.useMutation({
    onSuccess: async () => {
      toast.success(`${monthLabel} closing values saved.`);
      await Promise.all([
        utils.monthEnd.get.invalidate(),
        utils.monthEnd.getBalanceReviews.invalidate(),
        utils.stockPrice.getAll.invalidate(),
        utils.stockTicker.getAll.invalidate(),
        utils.exchangeRate.getAll.invalidate(),
        utils.exchangeRate.getPairs.invalidate(),
        utils.cashFlow.invalidate(),
        utils.envelope.getAll.invalidate(),
        utils.netWorthOverview.get.invalidate(),
        utils.netWorthAsset.getAll.invalidate(),
        utils.netWorthAsset.getDetailById.invalidate(),
        utils.netWorthAsset.getValueHistory.invalidate(),
        utils.netWorthDebt.getAll.invalidate(),
        utils.netWorthDebt.getDetailById.invalidate(),
        utils.netWorthDebt.getValueHistory.invalidate(),
        utils.dashboard.getSummary.invalidate(),
      ]);
      setDrafts((current) =>
        Object.fromEntries(
          Object.entries(current).filter(([, value]) => !isValidValue(value)),
        ),
      );
    },
    onError: (error) => toast.error(error.message),
  });

  const handleSave = () => {
    save.mutate({
      month,
      stockPrices: stocks.filter(isReady).map((row) => ({
        tickerId: row.tickerId,
        value: Number(getValue(row)),
      })),
      exchangeRates: rates.filter(isReady).map((row) => ({
        baseCurrency: row.baseCurrency,
        quoteCurrency: row.quoteCurrency,
        value: Number(getValue(row)),
      })),
    });
  };

  const updateValue = (key: string, value: string) => {
    setDrafts((current) => ({ ...current, [key]: value }));
  };

  if (!rows.length) {
    return (
      <p className="px-4 py-4 text-sm text-muted-foreground sm:px-5">
        No market data to update for {monthLabel}.
      </p>
    );
  }

  return (
    <>
      <div className="divide-y">
        {groups.map(({ title, columnLabel, rows }) => {
          const canCarryAll =
            rows.some((row) => row.previousValue) &&
            rows.some((row) => !isReady(row));
          return (
            <section key={title} aria-label={title}>
              <div className="flex items-center justify-between gap-2 bg-muted/40 px-4 py-2.5 sm:px-5">
                <h3 className="text-sm font-semibold">{title}</h3>
                {canCarryAll && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-auto px-2 py-1 text-muted-foreground"
                    disabled={save.isPending}
                    onClick={() =>
                      setDrafts((current) => ({
                        ...current,
                        ...Object.fromEntries(
                          rows.flatMap((row) =>
                            row.previousValue
                              ? [[row.key, row.previousValue.toString()]]
                              : [],
                          ),
                        ),
                      }))
                    }
                  >
                    <RotateCcw /> Use all previous
                  </Button>
                )}
              </div>
              <div
                aria-hidden="true"
                className={cn(
                  "hidden gap-4 border-b px-5 py-2 text-xs font-medium text-muted-foreground md:grid",
                  marketColumns,
                )}
              >
                <span>{columnLabel}</span>
                <span>Previous month</span>
                <span>Closing value</span>
              </div>
              <ul className="divide-y">
                {rows.map((row) => (
                  <UpdateRow
                    key={row.key}
                    row={row}
                    value={getValue(row)}
                    ready={isReady(row)}
                    disabled={save.isPending}
                    onChange={(value) => updateValue(row.key, value)}
                  />
                ))}
              </ul>
            </section>
          );
        })}
      </div>

      <div className="flex flex-col gap-3 border-t bg-muted/25 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-5">
        <p
          role="status"
          className="flex items-center gap-2 text-sm font-medium"
        >
          {allSaved && (
            <Check
              aria-hidden="true"
              className="size-4 text-financial-positive"
            />
          )}
          {allSaved
            ? "All closing values saved"
            : `${readyCount} of ${rows.length} values ready`}
        </p>
        {!allSaved && (
          <Button
            type="button"
            className="w-full shrink-0 sm:w-auto"
            disabled={!hasChanges || save.isPending}
            onClick={handleSave}
          >
            {save.isPending ? <Loader2 className="animate-spin" /> : <Save />}
            {allReady ? "Complete month" : "Save confirmed values"}
          </Button>
        )}
      </div>
    </>
  );
}

function UpdateRow({
  row,
  value,
  ready,
  disabled,
  onChange,
}: {
  row: MarketValue;
  value: string;
  ready: boolean;
  disabled: boolean;
  onChange: (value: string) => void;
}) {
  const { previousValue } = row;

  return (
    <li
      className={cn(
        "grid grid-cols-[minmax(0,0.75fr)_minmax(0,1.25fr)] gap-x-3 gap-y-2 px-4 py-3 md:items-center md:gap-x-4 md:px-5",
        marketColumns,
      )}
    >
      <div className="col-span-2 min-w-0 md:col-span-1">
        <p className="text-sm font-semibold [overflow-wrap:anywhere]">
          {row.title}
        </p>
        {row.description && (
          <p className="text-xs text-muted-foreground [overflow-wrap:anywhere]">
            {row.description}
          </p>
        )}
      </div>
      <div className="min-w-0">
        <p className="mb-1 text-xs text-muted-foreground md:hidden">
          Previous month
        </p>
        {previousValue ? (
          <button
            type="button"
            className="inline-flex max-w-full items-center gap-1.5 rounded text-left text-sm font-medium hover:underline focus-visible:outline focus-visible:outline-ring disabled:opacity-50"
            aria-label={`Use previous month value for ${row.title}`}
            disabled={disabled}
            onClick={() => onChange(previousValue.toString())}
          >
            <FormattedNumber
              value={previousValue}
              options={{ maximumFractionDigits: 8 }}
              className="min-w-0 [overflow-wrap:anywhere]"
            />
            <Copy
              aria-hidden="true"
              className="size-3 shrink-0 text-muted-foreground"
            />
          </button>
        ) : (
          <span className="text-sm text-muted-foreground">
            <span aria-hidden="true">—</span>
            <span className="sr-only">Not available</span>
          </span>
        )}
      </div>
      <div className="min-w-0 space-y-1">
        <p className="text-xs text-muted-foreground md:hidden">Closing value</p>
        <AmountInput
          aria-label={`Closing value for ${row.title}`}
          value={value}
          currency={row.currency}
          maxFractionDigits={8}
          placeholder="Enter value"
          disabled={disabled}
          onValueChange={onChange}
        />
        {ready ? (
          <span className="flex items-center gap-1 text-xs text-financial-positive">
            <Check aria-hidden="true" className="size-3" /> Ready
          </span>
        ) : isValidValue(value) ? (
          <Button
            type="button"
            variant="link"
            size="sm"
            className="h-auto p-0 text-xs"
            disabled={disabled}
            onClick={() => onChange(value)}
          >
            Confirm existing value
          </Button>
        ) : (
          <span className="block text-xs text-muted-foreground">
            Value required
          </span>
        )}
      </div>
    </li>
  );
}
