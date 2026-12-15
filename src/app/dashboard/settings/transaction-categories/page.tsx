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
import { ListFilter, Plus } from "lucide-react";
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
        <h1 className="text-xl font-semibold tracking-tight">
          Transaction categories
        </h1>

        <section className="min-w-0">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-end">
            <div className="min-w-0 flex-1">
              <label className="mb-2 block text-sm font-medium">
                Category type
              </label>
              <Select
                value={type}
                onValueChange={(value) => setType(value as TypeFilter)}
              >
                <SelectTrigger className="h-11 w-full bg-background/70 sm:w-64">
                  <ListFilter className="size-4" />
                  <SelectValue>{typeLabels[type]}</SelectValue>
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
            </div>
            <Button
              className="h-11 sm:px-5"
              onClick={() => setNewDialogOpen(true)}
            >
              <Plus /> Add category
            </Button>
          </div>
        </section>

        <section>
          <div className="mb-3 px-1">
            <h2 className="font-semibold">Categories</h2>
            <p className="mt-0.5 text-xs text-muted-foreground">
              {filteredData.length}{" "}
              {filteredData.length === 1 ? "category" : "categories"}
              {type === "ALL" ? "" : ` · ${typeLabels[type]}`}
            </p>
          </div>
          {isPending ? <TableSkeleton /> : <DataTable table={table} />}
        </section>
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
