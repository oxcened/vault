"use client";

import Link from "next/link";
import { format } from "date-fns";
import { RoundedCurrency } from "~/components/ui/number";
import { TransactionIcon } from "~/components/transactionTable/transaction-icon";
import { cn } from "~/lib/utils";
import { api } from "~/trpc/react";
import { type Prisma } from "@prisma/client";
import { HoldingIcon } from "~/components/holdings/holding-icon";
import { formatComparisonMonth } from "~/utils/date";

export function WhatChanged() {
  const { data } = api.dashboard.getSummary.useQuery();
  const holdingChanges = data?.holdingChanges ?? [];
  const cashFlowChanges = data?.cashFlowChanges ?? [];

  if (holdingChanges.length === 0 && cashFlowChanges.length === 0) return null;

  return (
    <section
      aria-labelledby="what-changed-heading"
      className="min-w-0 rounded-2xl border bg-card"
    >
      <h2
        id="what-changed-heading"
        className="border-b px-4 py-3.5 text-sm font-semibold sm:px-5"
      >
        What changed
      </h2>
      <div className="divide-y">
        {holdingChanges.length > 0 && (
          <div>
            <div className="px-4 pb-1 pt-3 sm:px-5">
              <p className="text-xs font-medium text-muted-foreground">
                Biggest net worth drivers
                {data?.previousNetWorthTimestamp && data.netWorth && (
                  <span className="font-normal">
                    {" "}
                    · vs{" "}
                    {formatComparisonMonth(
                      data.previousNetWorthTimestamp,
                      data.netWorth.timestamp,
                    )}
                  </span>
                )}
              </p>
            </div>
            <div className="divide-y">
              {holdingChanges.map((item) => {
                return (
                  <Link
                    key={`${item.kind}-${item.id}`}
                    href={`/dashboard/${item.kind === "asset" ? "assets" : "debts"}/${item.id}`}
                    className="flex items-center gap-3 px-4 py-2.5 transition-colors hover:bg-muted/40 sm:px-5"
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
                      <span className="block text-xs capitalize text-muted-foreground">
                        {item.kind}
                      </span>
                    </span>
                    <ChangeAmount value={item.change} />
                  </Link>
                );
              })}
            </div>
          </div>
        )}

        {cashFlowChanges.length > 0 && (
          <div>
            <div className="px-4 pb-1 pt-3 sm:px-5">
              <p className="text-xs font-medium text-muted-foreground">
                This month&apos;s biggest movements
              </p>
            </div>
            <div className="divide-y">
              {cashFlowChanges.map((item) => (
                <Link
                  key={item.id}
                  href={`/dashboard/transactions?type=${item.type}&month=${format(new Date(), "yyyy-MM")}&categoryId=${item.id}`}
                  className="flex items-center gap-3 px-4 py-2.5 transition-colors hover:bg-muted/40 sm:px-5"
                >
                  <TransactionIcon
                    category={item.name}
                    type={item.type}
                    size="sm"
                    neutral
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">
                      {item.name}
                    </span>
                    <span className="block text-xs capitalize text-muted-foreground">
                      {item.type.toLocaleLowerCase()}
                    </span>
                  </span>
                  <ChangeAmount value={item.amount} />
                </Link>
              ))}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}

function ChangeAmount({ value }: { value: Prisma.Decimal }) {
  return (
    <span
      className={cn(
        "shrink-0 text-sm font-medium",
        value.gt(0) ? "text-financial-positive" : "text-financial-negative",
      )}
    >
      <RoundedCurrency value={value} options={{ signDisplay: "always" }} />
    </span>
  );
}
