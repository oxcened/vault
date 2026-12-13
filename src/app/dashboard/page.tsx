"use client";

import { api } from "~/trpc/react";
import { SidebarTrigger } from "~/components/ui/sidebar";
import { Skeleton } from "~/components/ui/skeleton";
import FinancialRunway from "./FinancialRunway";
import NetWorthForecast from "./NetWorthForecast";
import { NetWorthCard } from "./NetWorthCard";
import { CashFlowCard } from "./CashFlowCard";
import { AddTransactionDropdown } from "~/components/add-transaction-dropdown";
import { RecentTransactionTable } from "~/components/transactionTable/recent-transaction-table";
import { CalendarClock, ChevronRight, RefreshCw } from "lucide-react";
import Link from "next/link";
import { format, subMonths } from "date-fns";
import { WhatChanged } from "./WhatChanged";
import { toMonthTimestamp } from "~/utils/date";

export default function OverviewPage() {
  const { data, isPending, refetch } = api.dashboard.getSummary.useQuery();
  const utils = api.useUtils();
  const { data: schedules = [] } = api.recurringTransaction.getAll.useQuery();
  const { data: monthlyUpdate } = api.monthEnd.get.useQuery({
    month: toMonthTimestamp(subMonths(new Date(), 1)),
  });
  const { data: transactions, isPending: transactionsPending } =
    api.transaction.getAll.useQuery({
      page: 1,
      pageSize: 5,
      sortOrder: "desc",
      sortField: "timestamp",
      includeTotal: false,
      statuses: ["POSTED"],
    });

  const handleTransactionCreated = () => {
    void refetch();
    void utils.transaction.getAll.invalidate();
    void utils.cashFlow.getMonthlyCashFlow.invalidate();
    void utils.cashFlow.getAll.invalidate();
    void utils.recurringTransaction.getAll.invalidate();
  };

  const endOfToday = new Date();
  endOfToday.setHours(23, 59, 59, 999);
  const attentionCount = schedules.filter(
    (schedule) => !schedule.isPaused && schedule.nextDate <= endOfToday,
  ).length;
  const marketDataAttentionCount = monthlyUpdate
    ? [...monthlyUpdate.stockPrices, ...monthlyUpdate.exchangeRates].filter(
        (item) => !item.isClosing,
      ).length
    : 0;

  const hasAttention = attentionCount > 0 || marketDataAttentionCount > 0;
  const hasChanges =
    (data?.holdingChanges.length ?? 0) > 0 ||
    (data?.cashFlowChanges.length ?? 0) > 0;

  return (
    <main className="flex-1 bg-muted/35">
      <div className="mx-auto w-full max-w-[72rem] px-4 pb-8 sm:px-6 lg:px-8">
        <header className="flex min-h-16 items-center gap-2 pr-12 md:gap-3 md:pr-0">
          <SidebarTrigger />
          <div className="mr-auto min-w-0">
            <h1 className="text-xl font-semibold tracking-tight sm:text-2xl">
              Overview
            </h1>
            <p className="text-xs text-muted-foreground">
              {format(new Date(), "EEEE, d MMMM")}
            </p>
          </div>
          {data && (
            <AddTransactionDropdown onSuccess={handleTransactionCreated} />
          )}
        </header>

        {isPending && (
          <div
            className="space-y-4 pb-6 sm:pt-3"
            role="status"
            aria-label="Loading overview"
          >
            <Skeleton className="h-[23rem] rounded-2xl" />
            <Skeleton className="h-28 rounded-2xl" />
            <Skeleton className="h-56 rounded-2xl" />
          </div>
        )}

        {!isPending && !data && (
          <p className="py-16 text-center text-sm text-muted-foreground">
            Couldn&apos;t load your overview.
          </p>
        )}

        {data && (
          <div className="space-y-4 sm:pt-3">
            <NetWorthCard />
            <CashFlowCard />

            <div
              className={
                hasAttention || hasChanges
                  ? "grid items-start gap-4 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]"
                  : undefined
              }
            >
              <RecentTransactionTable
                transactions={transactions?.items}
                isPending={transactionsPending}
              />

              {(hasAttention || hasChanges) && (
                <div className="min-w-0 space-y-4">
                  {hasAttention && (
                    <section
                      aria-labelledby="attention-heading"
                      className="rounded-2xl border bg-card"
                    >
                      <h2
                        id="attention-heading"
                        className="border-b px-4 py-3.5 text-sm font-semibold sm:px-5"
                      >
                        Needs attention
                      </h2>
                      <div className="divide-y">
                        {marketDataAttentionCount > 0 && (
                          <Link
                            href="/dashboard/monthly-update"
                            className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-muted/50 sm:px-5"
                          >
                            <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-muted text-muted-foreground">
                              <RefreshCw className="size-4" />
                            </span>
                            <span className="min-w-0 flex-1">
                              <span className="block text-sm font-medium">
                                {marketDataAttentionCount} market data update
                                {marketDataAttentionCount === 1
                                  ? " is"
                                  : "s are"}{" "}
                                due
                              </span>
                              <span className="block text-xs text-muted-foreground">
                                Confirm{" "}
                                {format(subMonths(new Date(), 1), "MMMM")}{" "}
                                closing values
                              </span>
                            </span>
                            <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
                          </Link>
                        )}
                        {attentionCount > 0 && (
                          <Link
                            href="/dashboard/transactions?view=scheduled"
                            className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-muted/50 sm:px-5"
                          >
                            <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-muted text-muted-foreground">
                              <CalendarClock className="size-4" />
                            </span>
                            <span className="min-w-0 flex-1">
                              <span className="block text-sm font-medium">
                                {attentionCount} scheduled transaction
                                {attentionCount === 1
                                  ? " needs"
                                  : "s need"}{" "}
                                attention
                              </span>
                              <span className="block text-xs text-muted-foreground">
                                Record or skip what&apos;s due
                              </span>
                            </span>
                            <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
                          </Link>
                        )}
                      </div>
                    </section>
                  )}

                  <WhatChanged />
                </div>
              )}
            </div>

            {data.netWorth && (
              <section
                aria-labelledby="outlook-heading"
                className="rounded-2xl border bg-card"
              >
                <h2
                  id="outlook-heading"
                  className="border-b px-4 py-3.5 text-sm font-semibold sm:px-5"
                >
                  Outlook
                </h2>
                <div className="grid divide-y lg:grid-cols-2 lg:divide-x lg:divide-y-0">
                  <NetWorthForecast />
                  <FinancialRunway />
                </div>
              </section>
            )}
          </div>
        )}
      </div>
    </main>
  );
}
