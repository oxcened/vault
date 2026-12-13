import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { cn } from "~/lib/utils";
import { formatDate } from "~/utils/date";
import { buttonVariants } from "../ui/button";
import { Currency } from "../ui/number";
import { Skeleton } from "../ui/skeleton";
import type { TransactionRow } from "./config";
import { TransactionIcon } from "./transaction-icon";

export type TransactionTableProps = {
  className?: string;
  transactions?: TransactionRow[];
  isPending?: boolean;
};

export function RecentTransactionTable({
  className,
  transactions = [],
  isPending,
}: TransactionTableProps) {
  return (
    <section
      aria-labelledby="recent-transactions-heading"
      className={cn("min-w-0 rounded-2xl border bg-card", className)}
    >
      <div className="flex min-h-12 items-center justify-between gap-2 border-b px-4 sm:px-5">
        <h2 id="recent-transactions-heading" className="text-sm font-semibold">
          Recent transactions
        </h2>
        <Link
          href="/dashboard/transactions"
          className={cn(
            buttonVariants({ variant: "ghost", size: "sm" }),
            "-mr-2 h-7 shrink-0 px-2 text-muted-foreground",
          )}
        >
          See all
          <ArrowRight className="size-4" />
        </Link>
      </div>

      <div className="divide-y">
        {isPending &&
          Array.from({ length: 5 }).map((_, index) => (
            <div
              key={index}
              className="flex items-center gap-3 px-4 py-3 sm:px-5"
            >
              <Skeleton className="size-7 shrink-0 rounded-full" />
              <div className="min-w-0 flex-1 space-y-1.5">
                <Skeleton className="h-4 w-40 max-w-full" />
                <Skeleton className="h-3 w-24 max-w-full" />
              </div>
              <Skeleton className="h-4 w-20" />
            </div>
          ))}

        {!isPending && transactions.length === 0 && (
          <p className="px-4 py-10 text-center text-sm text-muted-foreground">
            No transactions yet.
          </p>
        )}

        {!isPending &&
          transactions.map((transaction) => {
            const displayAmount = transaction.amount.mul(
              transaction.type === "EXPENSE" ? -1 : 1,
            );
            const isRefund =
              transaction.type === "EXPENSE" && transaction.amount.isNeg();

            return (
              <Link
                key={transaction.id}
                href="/dashboard/transactions"
                className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 px-4 py-3 transition-colors last:rounded-b-2xl hover:bg-muted/40 sm:px-5"
              >
                <TransactionIcon
                  category={transaction.category.name}
                  type={transaction.type}
                  isRefund={isRefund}
                  size="sm"
                  neutral
                />
                <span className="min-w-0">
                  <span className="block truncate text-sm font-medium">
                    {transaction.description}
                  </span>
                  <span className="block truncate text-xs text-muted-foreground">
                    {transaction.category.name} ·{" "}
                    {formatDate({
                      date: transaction.timestamp,
                      options: { month: "short", day: "numeric" },
                    })}
                  </span>
                </span>
                <Currency
                  value={displayAmount}
                  options={{
                    currency: transaction.currency,
                    signDisplay: "always",
                  }}
                  className={cn(
                    "text-sm",
                    displayAmount.isPos() && "text-financial-positive",
                    displayAmount.isNeg() && "text-financial-negative",
                  )}
                />
              </Link>
            );
          })}
      </div>
    </section>
  );
}
