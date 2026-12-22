"use client";

import type { ReactNode } from "react";
import type { TransactionRow } from "~/components/transactionTable/config";
import { Badge } from "~/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "~/components/ui/dialog";
import { Currency } from "~/components/ui/number";
import { cn } from "~/lib/utils";

type TransactionDetailLayoutProps = {
  transaction: Pick<
    TransactionRow,
    "description" | "amount" | "type" | "currency"
  >;
  status?: string;
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  children: ReactNode;
  actions: ReactNode;
};

export function TransactionDetailLayout({
  transaction,
  status,
  isOpen,
  onOpenChange,
  children,
  actions,
}: TransactionDetailLayoutProps) {
  const displayAmount = transaction.amount.mul(
    transaction.type === "EXPENSE" ? -1 : 1,
  );
  const isRefund = transaction.type === "EXPENSE" && transaction.amount.isNeg();
  const amountLabel = isRefund
    ? "Refund"
    : transaction.type === "EXPENSE"
      ? "Money out"
      : transaction.type === "INCOME"
        ? "Money in"
        : "Transfer";

  return (
    <Dialog open={isOpen} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-[26rem] gap-0 rounded-2xl bg-card p-0 shadow-2xl sm:rounded-2xl [&>button:last-child]:grid [&>button:last-child]:size-8 [&>button:last-child]:place-items-center [&>button:last-child]:rounded-full">
        <DialogHeader className="items-center gap-3 space-y-0 border-b px-5 pb-5 pt-6 sm:px-6 sm:text-center">
          <DialogTitle className="w-full px-7 text-base leading-snug [overflow-wrap:anywhere]">
            {transaction.description}
          </DialogTitle>
          <div className="flex min-w-0 max-w-full flex-col items-center gap-1.5">
            <Currency
              value={displayAmount}
              options={{
                currency: transaction.currency,
                signDisplay: "always",
              }}
              className={cn(
                "max-w-full text-[clamp(1.75rem,7vw,2.5rem)] font-semibold leading-none tracking-[-0.045em] [overflow-wrap:anywhere]",
                displayAmount.isPos() && "text-financial-positive",
                displayAmount.isNeg() && "text-financial-negative",
              )}
            />
            <div className="flex flex-wrap items-center justify-center gap-2">
              <DialogDescription className="text-xs">
                {amountLabel}
              </DialogDescription>
              {status && <Badge variant="secondary">{status}</Badge>}
            </div>
          </div>
        </DialogHeader>

        <dl className="divide-y px-5 text-sm sm:px-6">{children}</dl>

        <DialogFooter className="flex-row justify-between gap-2 border-t px-5 py-3 sm:justify-between sm:space-x-0 sm:px-6">
          {actions}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function TransactionDetailField({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <div className="grid grid-cols-[5rem_minmax(0,1fr)] items-baseline gap-3 py-3.5">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="text-right font-medium [overflow-wrap:anywhere]">
        {children}
      </dd>
    </div>
  );
}
