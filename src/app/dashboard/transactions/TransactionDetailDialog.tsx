"use client";

import { Pencil } from "lucide-react";
import {
  TransactionActions,
  type TransactionRow,
} from "~/components/transactionTable/config";
import { Button } from "~/components/ui/button";
import { formatDate } from "~/utils/date";
import {
  TransactionDetailField,
  TransactionDetailLayout,
} from "./TransactionDetailLayout";

export type TransactionDetailDialogProps = {
  transaction?: TransactionRow;
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  onEdit: (transaction: TransactionRow) => void;
};

export function TransactionDetailDialog({
  transaction,
  isOpen,
  onOpenChange,
  onEdit,
}: TransactionDetailDialogProps) {
  if (!transaction) return null;

  return (
    <TransactionDetailLayout
      transaction={transaction}
      status={transaction.status === "PLANNED" ? "Planned" : undefined}
      isOpen={isOpen}
      onOpenChange={onOpenChange}
      actions={
        <>
          <TransactionActions
            transaction={transaction}
            showEdit={false}
            showTriggerLabel
            onDeleted={() => onOpenChange(false)}
          />
          <Button
            type="button"
            onClick={() => {
              onOpenChange(false);
              onEdit(transaction);
            }}
          >
            <Pencil />
            Edit
          </Button>
        </>
      }
    >
      <TransactionDetailField label="Category">
        {transaction.category.name}
      </TransactionDetailField>
      <TransactionDetailField label="Date">
        <time dateTime={transaction.timestamp.toISOString()}>
          {formatDate({
            date: transaction.timestamp,
            options: { dateStyle: "medium", timeStyle: "short" },
          })}
        </time>
      </TransactionDetailField>
    </TransactionDetailLayout>
  );
}
