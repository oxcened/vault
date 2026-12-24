"use client";

import { SettingsPageShell } from "../settings-page-shell";
import { api } from "~/trpc/react";
import { TableSkeleton } from "~/components/table-skeleton";
import { DataTable } from "~/components/ui/data-table";
import { getCoreRowModel } from "@tanstack/react-table";
import { stockTickerColumns } from "./config";
import { useTable } from "~/hooks/useTable";
import { Button } from "~/components/ui/button";
import { Plus } from "lucide-react";
import { useState } from "react";
import NewStockTickerDialog from "./NewStockTickerDialog";

export default function StockTickersPage() {
  const {
    data = [],
    isPending,
    refetch,
  } = api.stockTicker.getAll.useQuery(undefined, {
    refetchOnMount: "always",
  });

  const table = useTable({
    data,
    columns: stockTickerColumns,
    getCoreRowModel: getCoreRowModel(),
    meta: {
      id: "stockTickers",
    },
  });

  const [isNewDialogOpen, setNewDialogOpen] = useState(false);

  return (
    <>
      <SettingsPageShell showBackLink>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-xl font-semibold tracking-tight">
            Stock tickers
          </h1>
          <Button className="shrink-0" onClick={() => setNewDialogOpen(true)}>
            <Plus /> Add ticker
          </Button>
        </div>

        <section>
          {isPending ? (
            <TableSkeleton />
          ) : (
            <DataTable table={table} className="rounded-xl" />
          )}
        </section>
      </SettingsPageShell>

      <NewStockTickerDialog
        key={`new-stock-ticker-dialog-${isNewDialogOpen}`}
        isOpen={isNewDialogOpen}
        onOpenChange={setNewDialogOpen}
        onSuccess={refetch}
      />
    </>
  );
}
