"use client";

import { TransactionTable } from "~/components/transactionTable/transaction-table";
import type Decimal from "decimal.js";
import { type TransactionType } from "@prisma/client";

export type Transaction = {
  id: string;
  amount: Decimal;
  currency: string;
  timestamp: Date;
  description: string;
  type: TransactionType;
  categoryId: string;
  category: {
    name: string;
  };
};

export default function TransactionsPage() {
  return (
    <main className="flex-1 bg-muted/35">
      <div className="mx-auto w-full max-w-[72rem] px-4 pb-8 sm:px-6 lg:px-8">
        <TransactionTable />
      </div>
    </main>
  );
}
