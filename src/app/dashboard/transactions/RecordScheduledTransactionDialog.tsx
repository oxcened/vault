"use client";

import { format } from "date-fns";
import { useId, useRef, useState } from "react";
import type { RecurringTransactionRow } from "~/components/transactionTable/recurring-transaction-list";
import { TransactionDatePicker } from "~/components/transactionTable/transaction-date-picker";
import { AmountInput } from "~/components/ui/amount-input";
import { Button } from "~/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "~/components/ui/dialog";
import { Label } from "~/components/ui/label";
import { getCurrencyFractionDigits } from "~/utils/currency";

type RecordScheduledTransactionDialogProps = {
  schedule: RecurringTransactionRow;
  isPending: boolean;
  error?: string;
  onCancel: () => void;
  onCloseAutoFocus: (event: Event) => void;
  onRecord: (values: { amount?: string; timestamp: Date }) => void;
};

export function RecordScheduledTransactionDialog({
  schedule,
  isPending,
  error,
  onCancel,
  onCloseAutoFocus,
  onRecord,
}: RecordScheduledTransactionDialogProps) {
  const amountId = useId();
  const dateId = useId();
  const heading = useRef<HTMLHeadingElement>(null);
  const scheduledAmount = schedule.amount.toFixed();
  const [amount, setAmount] = useState(scheduledAmount);
  const [date, setDate] = useState<Date | undefined>(() => {
    const now = new Date();
    return schedule.nextDate <= now ? schedule.nextDate : now;
  });
  const amountChanged = amount !== scheduledAmount;
  const amountValid =
    !amountChanged || /^-?(?:\d{1,20}(?:\.\d*)?|\.\d+)$/.test(amount);

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !isPending) onCancel();
      }}
    >
      <DialogContent
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          heading.current?.focus();
        }}
        onCloseAutoFocus={onCloseAutoFocus}
        className="max-w-md max-md:inset-x-0 max-md:bottom-0 max-md:top-auto max-md:max-h-[90dvh] max-md:max-w-none max-md:translate-x-0 max-md:translate-y-0 max-md:rounded-none max-md:rounded-t-2xl max-md:pb-[max(1.5rem,env(safe-area-inset-bottom))] max-md:data-[state=closed]:animate-none max-md:data-[state=open]:animate-none"
      >
        <div className="space-y-1.5 pr-8">
          <DialogTitle ref={heading} tabIndex={-1} className="outline-none">
            Record scheduled transaction
          </DialogTitle>
          <DialogDescription className="break-words">
            {schedule.description}
          </DialogDescription>
        </div>
        <form
          className="space-y-4"
          onSubmit={(event) => {
            event.preventDefault();
            if (!isPending && amountValid && date) {
              onRecord({
                amount: amountChanged ? amount : undefined,
                timestamp: date,
              });
            }
          }}
        >
          <fieldset disabled={isPending} className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor={amountId}>Amount</Label>
              <AmountInput
                id={amountId}
                currency={schedule.currency}
                value={amount}
                onValueChange={setAmount}
                aria-invalid={amount !== "" && !amountValid}
                maxFractionDigits={getCurrencyFractionDigits(schedule.currency)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor={dateId}>Transaction date</Label>
              <TransactionDatePicker
                id={dateId}
                calendarLabel="Transaction date calendar"
                value={date}
                onChange={setDate}
                mode="single"
                disabledDates={{ after: new Date() }}
              />
            </div>
          </fieldset>
          <div className="rounded-lg bg-muted/60 px-3 py-2.5 text-sm">
            {schedule.followingDate ? (
              <dl className="flex flex-wrap justify-between gap-x-3 gap-y-1">
                <dt className="text-muted-foreground">
                  Next due after recording
                </dt>
                <dd className="font-medium">
                  {format(schedule.followingDate, "d MMM yyyy")}
                </dd>
              </dl>
            ) : (
              <p className="text-muted-foreground">
                This one-time schedule ends after recording.
              </p>
            )}
          </div>
          {amount !== "" && !amountValid && (
            <p role="alert" className="text-sm text-destructive">
              Enter a valid amount with up to 20 digits before the decimal.
            </p>
          )}
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={isPending}
              onClick={onCancel}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={isPending || !date || !amountValid}>
              {isPending ? "Recording…" : "Record transaction"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
