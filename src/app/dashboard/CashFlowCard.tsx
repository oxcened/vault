"use client";

import { format } from "date-fns";
import { ArrowUpRight } from "lucide-react";
import Link from "next/link";

import { RoundedCurrency } from "~/components/ui/number";
import { cn } from "~/lib/utils";
import { api } from "~/trpc/react";
import { FinancialSparkline } from "./financial-sparkline";

export function CashFlowCard() {
  const { data } = api.dashboard.getSummary.useQuery();

  if (!data) return null;

  const { income, expenses, netFlow } = data.cashFlow;

  return (
    <section
      aria-labelledby="cash-flow-overview-heading"
      className="min-w-0 rounded-2xl border bg-card p-4 sm:px-7 sm:py-5"
    >
      <div className="flex items-center justify-between gap-3">
        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
          <h2 id="cash-flow-overview-heading" className="text-sm font-semibold">
            Cash flow
          </h2>
          <p className="text-xs text-muted-foreground">
            {data.cashFlowHasActivity
              ? format(new Date(), "MMMM yyyy")
              : "No activity this month"}
          </p>
        </div>
        <div className="ml-auto hidden shrink-0 sm:block">
          <FinancialSparkline
            data={data.cashFlowHistory.map(({ timestamp, netFlow }) => ({
              timestamp,
              value: netFlow,
            }))}
            label="cash-flow"
          />
        </div>
        <Link
          href="/dashboard/cash-flow"
          className="inline-flex shrink-0 items-center gap-1.5 rounded-md px-2 py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        >
          View cash flow
          <ArrowUpRight aria-hidden="true" className="size-3.5" />
        </Link>
      </div>
      <dl className="mt-3 grid grid-cols-3 divide-x">
        <div className="min-w-0 pr-2 sm:pr-4">
          <dt className="text-xs text-muted-foreground">Income</dt>
          <dd className="mt-1 break-words text-base font-semibold tracking-tight sm:text-xl">
            <RoundedCurrency value={income} />
          </dd>
        </div>
        <div className="min-w-0 px-2 sm:px-4">
          <dt className="text-xs text-muted-foreground">Expenses</dt>
          <dd className="mt-1 break-words text-base font-semibold tracking-tight sm:text-xl">
            <RoundedCurrency value={expenses} />
          </dd>
        </div>
        <div className="min-w-0 pl-2 sm:pl-4">
          <dt className="text-xs text-muted-foreground">Net flow</dt>
          <dd
            className={cn(
              "mt-1 break-words text-base font-semibold tracking-tight sm:text-xl",
              netFlow.gt(0) && "text-financial-positive",
              netFlow.lt(0) && "text-financial-negative",
            )}
          >
            <RoundedCurrency value={netFlow} />
          </dd>
        </div>
      </dl>
    </section>
  );
}
