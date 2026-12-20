import { TransactionType } from "@prisma/client";
import { useState } from "react";
import { api } from "~/trpc/react";
import { CsvExportDialog } from "../csv-export-dialog";
import { Input } from "../ui/input";
import { Label } from "../ui/label";
import { MultiSelect } from "../ui/multi-select";
import { TransactionCategoryFilter } from "./transaction-category-filter";

const typeOptions = Object.values(TransactionType).map((type) => ({
  value: type,
  label: type.charAt(0) + type.slice(1).toLowerCase(),
}));

export function TransactionExportDialog() {
  return (
    <CsvExportDialog
      title="Export transactions"
      description="Choose filters for this download, or leave them blank to export all transactions."
      endpoint="/api/transactions/export"
      errorMessage="Could not export transactions. Try again."
      compactTrigger
    >
      <TransactionExportFilters />
    </CsvExportDialog>
  );
}

function TransactionExportFilters() {
  const [types, setTypes] = useState<string[]>([]);
  const [categoryIds, setCategoryIds] = useState<string[]>([]);
  const { data: categories = [], isPending: isLoadingCategories } =
    api.transactionCategory.getAll.useQuery();

  return (
    <>
      {types.map((type) => (
        <input key={type} type="hidden" name="type" value={type} />
      ))}
      {categoryIds.map((categoryId) => (
        <input
          key={categoryId}
          type="hidden"
          name="categoryId"
          value={categoryId}
        />
      ))}
      <div className="space-y-2">
        <Label id="export-types-label" htmlFor="export-types">
          Types
        </Label>
        <MultiSelect
          id="export-types"
          type="button"
          aria-labelledby="export-types-label"
          options={typeOptions}
          onValueChange={setTypes}
          placeholder="All types"
          searchable={false}
          hideSelectAll
          modalPopover
        />
      </div>
      <div className="space-y-2">
        <Label id="export-categories-label" htmlFor="export-categories">
          Categories
        </Label>
        <TransactionCategoryFilter
          id="export-categories"
          aria-labelledby="export-categories-label"
          categories={categories}
          types={types.length ? types : undefined}
          isLoading={isLoadingCategories}
          onValueChange={setCategoryIds}
        />
      </div>
      <div className="space-y-2">
        <Label htmlFor="export-query">Description contains</Label>
        <Input id="export-query" name="query" type="search" />
      </div>
    </>
  );
}
