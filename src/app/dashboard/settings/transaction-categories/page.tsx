"use client";

import { SettingsPageShell } from "../settings-page-shell";
import { TransactionCategoryType } from "@prisma/client";
import { api } from "~/trpc/react";
import { TableSkeleton } from "~/components/table-skeleton";
import { DataTable } from "~/components/ui/data-table";
import { getCoreRowModel } from "@tanstack/react-table";
import { transactionCategoryColumns } from "./config";
import { useTable } from "~/hooks/useTable";
import { Button } from "~/components/ui/button";
import { Plus } from "lucide-react";
import { useMemo, useState } from "react";
import { CategoryDialog } from "./CategoryDialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "~/components/ui/select";

type TypeFilter = TransactionCategoryType | "ALL";

const typeLabels: Record<TypeFilter, string> = {
  ALL: "All types",
  INCOME: "Income",
  EXPENSE: "Expense",
  TRANSFER: "Transfer",
};

export default function TransactionCategoriesPage() {
  const { data, isPending } = api.transactionCategory.getAll.useQuery();
  const [type, setType] = useState<TypeFilter>("ALL");
  const filteredData = useMemo(
    () =>
      type === "ALL"
        ? (data ?? [])
        : (data ?? []).filter((category) => category.type === type),
    [data, type],
  );

  const table = useTable({
    data: filteredData,
    columns: transactionCategoryColumns,
    getCoreRowModel: getCoreRowModel(),
    meta: {
      id: "transactionCategories",
    },
  });
  const [isNewDialogOpen, setNewDialogOpen] = useState(false);

  return (
    <>
      <SettingsPageShell showBackLink>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-xl font-semibold tracking-tight">
            Transaction categories
          </h1>
          <div className="flex flex-wrap items-center gap-2">
            <Select
              value={type}
              onValueChange={(value) => setType(value as TypeFilter)}
            >
              <SelectTrigger
                aria-label="Filter by category type"
                className="w-auto gap-2 bg-background"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">{typeLabels.ALL}</SelectItem>
                {Object.values(TransactionCategoryType).map((value) => (
                  <SelectItem key={value} value={value}>
                    {typeLabels[value]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button onClick={() => setNewDialogOpen(true)}>
              <Plus /> Add category
            </Button>
          </div>
        </div>

        {isPending ? <TableSkeleton /> : <DataTable table={table} />}
      </SettingsPageShell>
      <CategoryDialog
        key={`new-category-${isNewDialogOpen}`}
        isOpen={isNewDialogOpen}
        defaultType={type === "ALL" ? undefined : type}
        onOpenChange={setNewDialogOpen}
      />
    </>
  );
}
