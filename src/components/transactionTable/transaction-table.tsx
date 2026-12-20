import {
  getCoreRowModel,
  type RowSelectionState,
  type SortingState,
} from "@tanstack/react-table";
import { AddTransactionDropdown } from "../add-transaction-dropdown";
import { DataTablePagination } from "../ui/data-table-pagination";
import { transactionColumns } from "./config";
import { api } from "~/trpc/react";
import { useRef, useState } from "react";
import { keepPreviousData } from "@tanstack/react-query";
import { Input } from "../ui/input";
import { SidebarTrigger } from "../ui/sidebar";
import { useDebouncedCallback } from "use-debounce";
import { Button } from "../ui/button";
import {
  ArrowDownLeft,
  ArrowUpRight,
  CalendarClock,
  CalendarPlus,
  ChevronDown,
  ChevronRight,
  FolderInput,
  Loader2,
  Search,
  Trash2,
  XIcon,
} from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "../ui/dropdown-menu";
import { useTable } from "~/hooks/useTable";
import { TransactionStatus, TransactionType } from "@prisma/client";
import { Tabs, TabsList, TabsTrigger } from "../ui/tabs";
import type { SortField } from "~/server/api/routers/transaction";
import { TransactionFiltersDialog } from "./transaction-filters-dialog";
import { TransactionExportDialog } from "./transaction-export-dialog";
import type { TransactionFilters as DialogTransactionFilters } from "./transaction-filters-form";
import { type TransactionRow } from "./config";
import { TransactionDetailDialog } from "~/app/dashboard/transactions/TransactionDetailDialog";
import EditTransactionDialog from "~/app/dashboard/transactions/EditTransactionDialog";
import { TransactionMobileList } from "./transaction-mobile-list";
import { BulkChangeCategoryDialog } from "./bulk-change-category-dialog";
import { Skeleton } from "../ui/skeleton";
import { RecurringTransactionList } from "./recurring-transaction-list";
import { RecurringTransactionDialog } from "~/app/dashboard/transactions/RecurringTransactionDialog";
import { useConfirmDelete } from "../confirm-delete-modal";
import { toast } from "sonner";
import { useSearchParams } from "next/navigation";
import {
  endOfDay,
  endOfMonth,
  isValid,
  parse,
  parseISO,
  startOfMonth,
} from "date-fns";

type View = "TRANSACTIONS" | "SCHEDULED";

function readFilterDate(value: string | null) {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return undefined;
  const date = parseISO(value);
  return isValid(date) ? date : undefined;
}

export function TransactionTable() {
  const searchParams = useSearchParams();
  const [pagination, setPagination] = useState({ pageIndex: 0, pageSize: 20 });
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [detailTransaction, setDetailTransaction] = useState<TransactionRow>();
  const [editingTransaction, setEditingTransaction] =
    useState<TransactionRow>();
  const [view, setView] = useState<View>(() =>
    searchParams.get("view") === "scheduled" ? "SCHEDULED" : "TRANSACTIONS",
  );
  const [rowSelection, setRowSelection] = useState<RowSelectionState>({});
  const [isScheduleDialogOpen, setScheduleDialogOpen] = useState(false);
  const [scheduleType, setScheduleType] = useState<TransactionType>(
    TransactionType.EXPENSE,
  );
  const [isBulkCategoryDialogOpen, setBulkCategoryDialogOpen] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const { data: schedules = [] } = api.recurringTransaction.getAll.useQuery();
  const endOfToday = new Date();
  endOfToday.setHours(23, 59, 59, 999);
  const attentionCount = schedules.filter(
    (schedule) => !schedule.isPaused && schedule.nextDate <= endOfToday,
  ).length;

  const search = useDebouncedCallback((value: string) => {
    setDebouncedQuery(value);
    setPagination((state) => ({ ...state, pageIndex: 0 }));
  }, 1000);

  const handleClear = () => {
    search.cancel();
    if (inputRef.current) inputRef.current.value = "";
    setDebouncedQuery("");
    setPagination((state) => ({ ...state, pageIndex: 0 }));
  };

  const [filters, setFilters] = useState<DialogTransactionFilters>(() => {
    const requestedType = searchParams.get("type");
    const types = Object.values(TransactionType).includes(
      requestedType as TransactionType,
    )
      ? [requestedType as TransactionType]
      : Object.values(TransactionType);
    const requestedMonth = searchParams.get("month");
    const month = requestedMonth
      ? parse(requestedMonth, "yyyy-MM", new Date())
      : undefined;
    const requestedCategoryId = searchParams.get("categoryId");
    const from = readFilterDate(searchParams.get("from"));
    const to = readFilterDate(searchParams.get("to"));
    const dateRange =
      from && to && from <= to
        ? { from, to: endOfDay(to) }
        : month && isValid(month)
          ? { from: startOfMonth(month), to: endOfMonth(month) }
          : undefined;

    return {
      types,
      categories: requestedCategoryId ? [requestedCategoryId] : [],
      dateRange,
    };
  });

  const [sorting, setSorting] = useState<SortingState>([
    {
      id: "timestamp",
      desc: true,
    },
  ]);

  const { data, isPending } = api.transaction.getAll.useQuery(
    {
      page: pagination.pageIndex + 1,
      pageSize: pagination.pageSize,
      sortOrder: sorting[0]?.desc ? "desc" : "asc",
      sortField: (sorting[0]?.id as SortField) ?? "timestamp",
      includeTotal: true,
      query: debouncedQuery,
      types: filters.types,
      statuses: [TransactionStatus.POSTED],
      timestampTo: filters.dateRange?.to,
      timestampFrom: filters.dateRange?.from,
      categoryIds: filters.categories,
    },
    {
      placeholderData: keepPreviousData,
      enabled: view === "TRANSACTIONS",
      meta: {
        persist: false,
      },
    },
  );

  const table = useTable({
    data: data?.items ?? [],
    columns: transactionColumns,
    getCoreRowModel: getCoreRowModel(),
    state: { pagination, rowSelection, sorting },
    getRowId: (row) => row.id,
    enableRowSelection: true,
    onRowSelectionChange: setRowSelection,
    onPaginationChange: setPagination,
    manualPagination: true,
    pageCount: data?.totalPages ?? 1,
    meta: {
      id: "transactions",
    },
    initialState: {
      columnVisibility: {
        type: false,
        status: false,
      },
    },
    onSortingChange: setSorting,
    enableSorting: true,
  });

  const utils = api.useUtils();
  const { confirm, modal: confirmDeleteModal } = useConfirmDelete();

  const handleCreated = () => {
    void utils.transaction.getAll.invalidate();
    void utils.cashFlow.getMonthlyCashFlow.invalidate();
    void utils.cashFlow.getAll.invalidate();
    void utils.dashboard.getSummary.invalidate();
    void utils.recurringTransaction.getAll.invalidate();
    void utils.transactionTemplate.getFrequent.invalidate();
  };

  const selectedIds = Object.entries(rowSelection)
    .filter(([, selected]) => selected)
    .map(([id]) => id);
  const selectedTypes = Array.from(
    new Set(
      (data?.items ?? [])
        .filter((transaction) => selectedIds.includes(transaction.id))
        .map((transaction) => transaction.type),
    ),
  );
  const deleteMany = api.transaction.deleteMany.useMutation({
    onSuccess: ({ count }) => {
      toast.success(`${count} transaction${count === 1 ? "" : "s"} deleted.`);
      setRowSelection({});
      handleCreated();
    },
  });

  const handleBulkDelete = () => {
    const count = selectedIds.length;
    confirm({
      itemType: count === 1 ? "transaction" : "transactions",
      itemCount: count,
      onConfirm: () => deleteMany.mutate({ ids: selectedIds }),
    });
  };

  const handleFilterDialogSubmit = (newFilters: DialogTransactionFilters) => {
    setFilters(newFilters);
    setPagination((state) => ({ ...state, pageIndex: 0 }));
  };

  return (
    <div>
      <header className="flex min-h-16 items-center gap-2 pr-12 md:pr-0">
        <SidebarTrigger />
        <div className="ml-auto flex items-center gap-2">
          {view === "TRANSACTIONS" ? (
            <>
              <TransactionExportDialog />
              <AddTransactionDropdown onSuccess={handleCreated} />
            </>
          ) : (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button type="button">
                  <CalendarPlus />
                  Add
                  <ChevronDown />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem
                  onClick={() => {
                    setScheduleType(TransactionType.EXPENSE);
                    setScheduleDialogOpen(true);
                  }}
                >
                  <ArrowUpRight />
                  Expense
                </DropdownMenuItem>
                <DropdownMenuItem
                  onClick={() => {
                    setScheduleType(TransactionType.INCOME);
                    setScheduleDialogOpen(true);
                  }}
                >
                  <ArrowDownLeft />
                  Income
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </div>
      </header>

      <div className="space-y-4 sm:pt-3">
        {view === "TRANSACTIONS" && attentionCount > 0 && (
          <Button
            type="button"
            variant="outline"
            className="h-auto w-full min-w-0 justify-start gap-3 whitespace-normal rounded-2xl bg-card px-4 py-3 text-left shadow-none hover:bg-muted/50 sm:px-5"
            onClick={() => setView("SCHEDULED")}
          >
            <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-muted text-muted-foreground">
              <CalendarClock className="size-4" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-medium">
                {attentionCount} scheduled transaction
                {attentionCount === 1 ? " needs" : "s need"} attention
              </span>
              <span className="block text-xs font-normal text-muted-foreground">
                Record or skip what&apos;s due
              </span>
            </span>
            <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
          </Button>
        )}

        {view === "TRANSACTIONS" && selectedIds.length > 0 && (
          <div className="fixed bottom-6 left-1/2 z-50 hidden w-[min(32rem,calc(100vw-2rem))] -translate-x-1/2 items-center gap-2 rounded-xl border bg-popover/95 px-3 py-2 shadow-2xl backdrop-blur md:flex">
            <span className="mr-auto text-sm font-medium">
              {selectedIds.length} selected
            </span>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => setRowSelection({})}
            >
              Clear
            </Button>
            {selectedTypes.length === 1 && (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => setBulkCategoryDialogOpen(true)}
              >
                <FolderInput />
                Category
              </Button>
            )}
            <Button
              type="button"
              size="sm"
              variant="destructive"
              disabled={deleteMany.isPending}
              onClick={handleBulkDelete}
            >
              {deleteMany.isPending ? (
                <Loader2 className="animate-spin" />
              ) : (
                <Trash2 />
              )}
              Delete
            </Button>
          </div>
        )}

        <section
          aria-labelledby="transactions-heading"
          className="overflow-hidden rounded-2xl border bg-card"
        >
          <div className="px-4 py-3 sm:px-5">
            <h1 id="transactions-heading" className="sr-only">
              Transactions
            </h1>
            <Tabs
              className="max-w-full"
              value={view}
              onValueChange={(value) => setView(value as View)}
            >
              <TabsList aria-label="Transaction view" className="h-8 p-0.5">
                <TabsTrigger
                  value={"TRANSACTIONS" satisfies View}
                  className="h-7 gap-1.5 px-2.5 text-xs"
                >
                  Transactions
                </TabsTrigger>
                <TabsTrigger
                  value={"SCHEDULED" satisfies View}
                  className="h-7 gap-1.5 px-2.5 text-xs"
                >
                  Scheduled
                  {attentionCount > 0 && (
                    <span className="inline-flex min-w-4 items-center justify-center rounded-full bg-foreground/10 px-1 text-[10px] font-medium leading-4 text-foreground">
                      {attentionCount}
                    </span>
                  )}
                </TabsTrigger>
              </TabsList>
            </Tabs>
          </div>
          {view === "TRANSACTIONS" && (
            <>
              <div className="flex gap-2 border-t px-4 py-3 sm:px-5">
                <div className="relative min-w-0 flex-1">
                  <Search
                    aria-hidden="true"
                    className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
                  />
                  <Input
                    ref={inputRef}
                    aria-label="Search transactions"
                    className="pl-9 pr-9 shadow-none"
                    placeholder="Search"
                    defaultValue={debouncedQuery}
                    onChange={(e) => search(e.target.value)}
                  />

                  {debouncedQuery && (
                    <Button
                      type="button"
                      className="absolute right-1 top-1/2 size-7 -translate-y-1/2"
                      size="icon"
                      variant="ghost"
                      onClick={handleClear}
                    >
                      <XIcon />
                      <span className="sr-only">Clear search</span>
                    </Button>
                  )}
                </div>
                <TransactionFiltersDialog
                  defaultValues={filters}
                  onSubmit={handleFilterDialogSubmit}
                  showDateRangeFilter
                />
              </div>
              <div className="border-t">
                {isPending ? (
                  <div>
                    {Array.from({ length: 8 }).map((_, index) => (
                      <div
                        key={index}
                        className="flex items-center gap-3 border-b px-4 py-3 last:border-b-0 sm:px-5"
                      >
                        <Skeleton className="size-7 shrink-0 rounded-full" />
                        <div className="flex-1 space-y-1.5">
                          <Skeleton className="h-4 w-2/3" />
                          <Skeleton className="h-3 w-1/3" />
                        </div>
                        <div className="space-y-1.5">
                          <Skeleton className="ml-auto h-4 w-16" />
                          <Skeleton className="ml-auto h-3 w-10" />
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <TransactionMobileList
                    transactions={data?.items ?? []}
                    onTransactionClick={setDetailTransaction}
                    selectedIds={selectedIds}
                    onSelectedChange={(id, selected) =>
                      setRowSelection((state) => {
                        const next = { ...state };
                        if (selected) {
                          next[id] = true;
                        } else {
                          delete next[id];
                        }
                        return next;
                      })
                    }
                    allSelected={table.getIsAllPageRowsSelected()}
                    someSelected={table.getIsSomePageRowsSelected()}
                    onToggleAll={(selected) =>
                      table.toggleAllPageRowsSelected(selected)
                    }
                  />
                )}
              </div>
              {((data?.items.length ?? 0) > 0 || pagination.pageIndex > 0) && (
                <div className="border-t bg-muted/25 px-4 py-3 sm:px-5">
                  <DataTablePagination table={table} />
                </div>
              )}
            </>
          )}
        </section>
        {view === "SCHEDULED" && <RecurringTransactionList />}
      </div>

      <TransactionDetailDialog
        transaction={detailTransaction}
        isOpen={!!detailTransaction}
        onOpenChange={(open) => {
          if (!open) setDetailTransaction(undefined);
        }}
        onEdit={(transaction) => setEditingTransaction(transaction)}
      />

      <EditTransactionDialog
        key={`table-edit-transaction-dialog-${editingTransaction?.id ?? "closed"}`}
        transaction={editingTransaction}
        isOpen={!!editingTransaction}
        onOpenChange={(open) => {
          if (!open) setEditingTransaction(undefined);
        }}
        onSuccess={handleCreated}
      />

      <BulkChangeCategoryDialog
        key={`bulk-change-category-dialog-${isBulkCategoryDialogOpen}`}
        isOpen={isBulkCategoryDialogOpen}
        onOpenChange={setBulkCategoryDialogOpen}
        transactionIds={selectedIds}
        transactionTypes={selectedTypes}
        onSuccess={() => {
          setRowSelection({});
          handleCreated();
        }}
      />

      <RecurringTransactionDialog
        key={`header-schedule-dialog-${isScheduleDialogOpen}-${scheduleType}`}
        isOpen={isScheduleDialogOpen}
        onOpenChange={setScheduleDialogOpen}
        onSuccess={handleCreated}
        type={scheduleType}
      />
      {confirmDeleteModal}
    </div>
  );
}
