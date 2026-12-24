"use client";

import { useEffect, useRef, useState } from "react";
import type Decimal from "decimal.js";
import {
  ArchiveIcon,
  ChevronDownIcon,
  Loader2Icon,
  MoreHorizontalIcon,
  PencilIcon,
  PlusIcon,
} from "lucide-react";
import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "~/components/ui/dropdown-menu";
import {
  Currency,
  RoundedCurrency,
  RoundedNumber,
} from "~/components/ui/number";
import { SidebarTrigger } from "~/components/ui/sidebar";
import { TableSkeleton } from "~/components/table-skeleton";
import { HoldingIcon } from "~/components/holdings/holding-icon";
import { useConfirmDelete } from "~/components/confirm-delete-modal";
import { APP_CURRENCY } from "~/constants";
import { cn } from "~/lib/utils";
import { formatComparisonMonth, formatDate } from "~/utils/date";
import { ValuationChart } from "./valuation-chart";
import {
  ValuationBreakdown,
  ValuationInputAmount,
  type ValuationInput,
} from "./valuation-breakdown";
import { formatSnapshotMonth, isRecorded } from "./value-history";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "~/components/ui/alert-dialog";

export type ValueHistoryRow = {
  timestamp: Date;
  quantity: Decimal;
  quantityId: string | null;
  quantityIsCarried: boolean | null;
  stockPrice?: Decimal | null;
  stockPriceId?: string | null;
  stockPriceIsCarried?: boolean | null;
  fxRate: Decimal | null;
  fxRateId: string | null;
  fxRateIsCarried: boolean | null;
  valueInTarget: Decimal;
};

export type HistoryRange = "6M" | "1Y" | "ALL";
export function HoldingDetail({
  holdingCurrency,
  holdingComputedValue,
  holdingName,
  holdingBrandId,
  holdingCategory = "Other",
  isLiquid = false,
  isCategoryStock = false,
  isPending,
  latestStockPrice,
  latestPriceUpdatedAt,
  ticker,
  tickerExchange,
  tickerName,
  valueHistory = [],
  historyRange,
  onHistoryRangeChange,
  recordedOnly,
  onRecordedOnlyChange,
  allValueHistory,
  allValueHistoryError,
  onRetryAllValueHistory,
  nextValueHistoryRow,
  hasMoreValueHistory = false,
  isFetchingMoreValueHistory = false,
  type,
  quantity,
  archivedAt,
  onQuantityEdit,
  onQuantityDelete,
  onNewHolding,
  onEditHolding,
  onArchiveHolding,
  onDeleteHolding,
  onLoadMoreValueHistory,
}: {
  holdingName?: string;
  holdingBrandId?: string | null;
  holdingCategory?: string;
  isLiquid?: boolean;
  isPending: boolean;
  holdingComputedValue?: Decimal;
  holdingCurrency?: string;
  isCategoryStock?: boolean;
  ticker?: string;
  tickerName?: string;
  tickerExchange?: string;
  latestStockPrice?: Decimal;
  latestPriceUpdatedAt?: Date;
  valueHistory?: ValueHistoryRow[];
  historyRange: HistoryRange;
  onHistoryRangeChange: (range: HistoryRange) => void;
  recordedOnly: boolean;
  onRecordedOnlyChange: (recordedOnly: boolean) => void;
  allValueHistory?: ValueHistoryRow[];
  allValueHistoryError: boolean;
  onRetryAllValueHistory: () => void;
  nextValueHistoryRow?: ValueHistoryRow;
  hasMoreValueHistory?: boolean;
  isFetchingMoreValueHistory?: boolean;
  type: "asset" | "debt";
  quantity?: Decimal;
  archivedAt?: Date | null;
  onQuantityEdit: (args: { id: string }) => void;
  onQuantityDelete: (args: { timestamp: Date }) => void;
  onNewHolding: () => void;
  onEditHolding: () => void;
  onArchiveHolding: () => void;
  onDeleteHolding: () => void;
  onLoadMoreValueHistory: () => void;
}) {
  const [isArchiveDialogOpen, setArchiveDialogOpen] = useState(false);
  const { confirm: confirmHoldingDelete, modal: holdingDeleteModal } =
    useConfirmDelete();
  const previous = valueHistory[1];
  const change =
    previous && holdingComputedValue?.minus(previous.valueInTarget);
  const input = {
    isStock: isCategoryStock,
    currency: holdingCurrency ?? APP_CURRENCY,
  };
  const fullHistory = hasMoreValueHistory ? allValueHistory : valueHistory;
  const fullHistoryStatus = (
    <div
      role="status"
      className="flex items-center justify-center gap-2 text-sm text-muted-foreground"
    >
      {allValueHistoryError ? (
        <>
          Couldn’t load full history.
          <Button variant="outline" size="sm" onClick={onRetryAllValueHistory}>
            Retry
          </Button>
        </>
      ) : (
        <>
          <Loader2Icon aria-hidden="true" className="size-4 animate-spin" />
          Loading full history
        </>
      )}
    </div>
  );

  return (
    <>
      <main className="flex-1 bg-muted/35">
        <div className="mx-auto w-full max-w-[72rem] px-4 pb-8 sm:px-6 lg:px-8">
          <header className="flex min-h-16 items-center gap-2 pr-12 md:gap-3 md:pr-0">
            <SidebarTrigger />
          </header>
          <div className="space-y-4 sm:pt-3">
            {isPending ? (
              <TableSkeleton />
            ) : (
              <div className="flex flex-col gap-4">
                <section aria-labelledby="holding-title">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="flex min-w-0 max-w-full items-center gap-4">
                      <HoldingIcon
                        category={holdingCategory}
                        type={type}
                        brandId={holdingBrandId}
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <h1
                            id="holding-title"
                            className="truncate text-2xl font-semibold tracking-tight sm:text-3xl"
                          >
                            {holdingName}
                          </h1>
                          {archivedAt && (
                            <ArchiveIcon className="size-4 shrink-0 text-muted-foreground" />
                          )}
                        </div>
                        <p className="mt-1 truncate text-sm text-muted-foreground">
                          {holdingCategory} · {holdingCurrency}
                          {type === "asset" && isLiquid ? " · Liquid" : ""}
                        </p>
                        {archivedAt && (
                          <p className="mt-0.5 text-xs text-muted-foreground">
                            Archived{" "}
                            {formatDate({
                              date: archivedAt,
                              options: {
                                month: "short",
                                day: "numeric",
                                year: "numeric",
                              },
                            })}
                          </p>
                        )}
                      </div>
                    </div>
                    <div className="flex gap-2">
                      {!archivedAt && (
                        <Button onClick={onNewHolding}>
                          <PlusIcon />
                          Add valuation
                        </Button>
                      )}
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="outline" size="icon">
                            <MoreHorizontalIcon />
                            <span className="sr-only">Holding actions</span>
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem onClick={onEditHolding}>
                            <PencilIcon /> Edit holding
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            onClick={() =>
                              archivedAt
                                ? onArchiveHolding()
                                : setArchiveDialogOpen(true)
                            }
                          >
                            {archivedAt
                              ? "Restore"
                              : quantity && !quantity.eq(0)
                                ? "Change to zero and archive"
                                : "Archive"}
                          </DropdownMenuItem>
                          <DropdownMenuSeparator />
                          <DropdownMenuItem
                            className="text-destructive focus:text-destructive"
                            onClick={() =>
                              confirmHoldingDelete({
                                itemType: type,
                                itemName: holdingName,
                                onConfirm: onDeleteHolding,
                              })
                            }
                          >
                            Delete
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </div>
                  </div>
                  <div className="mt-4 rounded-2xl border bg-card px-4 py-5 sm:px-7 sm:py-6">
                    <div className="flex flex-wrap items-end justify-between gap-4">
                      <div>
                        <p className="text-xs text-muted-foreground">
                          Current value
                        </p>
                        <p className="text-4xl font-semibold tracking-tight">
                          {holdingComputedValue ? (
                            <RoundedCurrency value={holdingComputedValue} />
                          ) : (
                            "—"
                          )}
                        </p>
                      </div>
                      {change && previous && (
                        <div className="text-right">
                          <p
                            className={cn(
                              "text-sm font-medium",
                              change.gt(0)
                                ? "text-financial-positive"
                                : change.lt(0)
                                  ? "text-financial-negative"
                                  : "text-muted-foreground",
                            )}
                          >
                            <RoundedCurrency
                              value={change}
                              options={{ signDisplay: "always" }}
                            />
                          </p>
                          <p className="text-[11px] text-muted-foreground">
                            vs{" "}
                            {formatComparisonMonth(
                              previous.timestamp,
                              new Date(),
                            )}
                          </p>
                        </div>
                      )}
                    </div>
                    {isCategoryStock && (
                      <div className="mt-3 flex flex-wrap items-center gap-3 text-sm">
                        {quantity && (
                          <Badge variant="secondary" className="gap-1">
                            <RoundedNumber value={quantity} />
                            <span>shares</span>
                          </Badge>
                        )}
                        {latestStockPrice && (
                          <span className="text-muted-foreground">
                            {(tickerName ?? ticker) && (
                              <>{tickerName ?? ticker} · </>
                            )}
                            <Currency
                              value={latestStockPrice}
                              options={{
                                currency: holdingCurrency,
                                maximumFractionDigits: 2,
                              }}
                            />
                            {tickerExchange ? ` · ${tickerExchange}` : ""}
                            {latestPriceUpdatedAt && (
                              <>
                                {" "}
                                · Updated{" "}
                                <time
                                  dateTime={latestPriceUpdatedAt.toISOString()}
                                >
                                  {formatDate({
                                    date: latestPriceUpdatedAt,
                                    options: {
                                      dateStyle: "medium",
                                      timeStyle: "short",
                                    },
                                  })}
                                </time>
                              </>
                            )}
                          </span>
                        )}
                      </div>
                    )}
                    {valueHistory.length > 1 && (
                      <ValuationChart
                        range={historyRange}
                        onRangeChange={onHistoryRangeChange}
                        history={
                          historyRange === "ALL" ? fullHistory : valueHistory
                        }
                        nextRow={
                          historyRange === "ALL"
                            ? undefined
                            : nextValueHistoryRow
                        }
                        input={input}
                        loading={fullHistoryStatus}
                      />
                    )}
                  </div>
                </section>

                <section aria-labelledby="valuation-history-title">
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <h2
                      id="valuation-history-title"
                      className="text-base font-semibold"
                    >
                      Valuation history
                    </h2>
                    <div
                      className="flex rounded-md border bg-card p-0.5"
                      role="group"
                      aria-label="Valuation history view"
                    >
                      <Button
                        variant={recordedOnly ? "ghost" : "secondary"}
                        size="sm"
                        aria-pressed={!recordedOnly}
                        onClick={() => onRecordedOnlyChange(false)}
                      >
                        All months
                      </Button>
                      <Button
                        variant={recordedOnly ? "secondary" : "ghost"}
                        size="sm"
                        aria-pressed={recordedOnly}
                        onClick={() => onRecordedOnlyChange(true)}
                      >
                        Recorded entries
                      </Button>
                    </div>
                  </div>
                  {recordedOnly && !fullHistory ? (
                    <div className="rounded-2xl border bg-card p-6">
                      {fullHistoryStatus}
                    </div>
                  ) : (
                    <ValuationHistoryList
                      rows={(recordedOnly ? fullHistory : valueHistory) ?? []}
                      input={input}
                      recordedOnly={recordedOnly}
                      readOnly={!!archivedAt}
                      nextRow={recordedOnly ? undefined : nextValueHistoryRow}
                      hasMore={!recordedOnly && hasMoreValueHistory}
                      isFetchingMore={isFetchingMoreValueHistory}
                      onLoadMore={onLoadMoreValueHistory}
                      onEdit={onQuantityEdit}
                      onDelete={onQuantityDelete}
                    />
                  )}
                </section>
              </div>
            )}
          </div>
        </div>
      </main>
      <AlertDialog
        open={isArchiveDialogOpen}
        onOpenChange={setArchiveDialogOpen}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {quantity && !quantity.eq(0)
                ? `Change ${holdingName} to zero and archive?`
                : `Archive ${holdingName}?`}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {quantity && !quantity.eq(0) && (
                <>A zero valuation will be recorded for the current month. </>
              )}
              This holding will be removed from your active portfolio and
              totals. You can restore it at any time.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                onArchiveHolding();
                setArchiveDialogOpen(false);
              }}
            >
              {quantity && !quantity.eq(0)
                ? "Change to zero and archive"
                : "Archive"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      {holdingDeleteModal}
    </>
  );
}

function ValuationHistoryList({
  rows,
  input,
  recordedOnly,
  readOnly,
  nextRow,
  hasMore,
  isFetchingMore,
  onLoadMore,
  onEdit,
  onDelete,
}: {
  rows: ValueHistoryRow[];
  input: ValuationInput;
  recordedOnly: boolean;
  readOnly: boolean;
  nextRow?: ValueHistoryRow;
  hasMore: boolean;
  isFetchingMore: boolean;
  onLoadMore: () => void;
  onEdit: (args: { id: string }) => void;
  onDelete: (args: { timestamp: Date }) => void;
}) {
  const { confirm, modal } = useConfirmDelete();
  const [expandedMonth, setExpandedMonth] = useState<number>();
  const loadMoreRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const target = loadMoreRef.current;
    if (!target || !hasMore) return;

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting && !isFetchingMore) {
          onLoadMore();
        }
      },
      { rootMargin: "200px" },
    );
    observer.observe(target);
    return () => observer.disconnect();
  }, [hasMore, isFetchingMore, onLoadMore]);

  const visibleRows = rows.flatMap((row, index) =>
    !recordedOnly || isRecorded(row)
      ? [{ row, previous: rows[index + 1] ?? nextRow }]
      : [],
  );

  return (
    <>
      <div className="divide-y overflow-hidden rounded-2xl border bg-card">
        {visibleRows.length === 0 && (
          <p className="px-5 py-8 text-center text-sm text-muted-foreground">
            {recordedOnly
              ? "No recorded valuations yet."
              : "No valuations yet."}
          </p>
        )}
        {visibleRows.length > 0 && (
          <div
            aria-hidden="true"
            className="hidden items-center gap-4 bg-muted/25 px-5 py-2 text-xs font-medium text-muted-foreground sm:flex"
          >
            <span className="flex-1">Month and source</span>
            <span className="w-36 text-right">Value</span>
            <span className="w-32 text-right">Change</span>
            <span className="w-[4.5rem]" />
          </div>
        )}
        {visibleRows.map(({ row, previous }) => {
          const month = formatSnapshotMonth(row.timestamp);
          const monthKey = row.timestamp.getTime();
          const isExpanded = expandedMonth === monthKey;
          const detailsId = `valuation-details-${monthKey}`;
          const recorded = isRecorded(row);
          const editable = !readOnly && recorded && row.quantityId;
          const change =
            previous && row.valueInTarget.minus(previous.valueInTarget);
          return (
            <div key={monthKey}>
              <div className="flex items-center gap-1 px-2 sm:gap-2 sm:px-4">
                <button
                  type="button"
                  className="group flex min-w-0 flex-1 items-center gap-2 rounded-md px-2 py-3 text-left hover:bg-muted/40 focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring sm:gap-4 sm:px-1"
                  aria-expanded={isExpanded}
                  aria-controls={detailsId}
                  onClick={() =>
                    setExpandedMonth(isExpanded ? undefined : monthKey)
                  }
                >
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-medium">{month}</span>
                    <span className="mt-1 block text-xs text-muted-foreground">
                      {recorded ? (
                        <>
                          <span className="font-medium text-foreground">
                            Recorded
                          </span>
                          {" · "}
                          <ValuationInputAmount row={row} input={input} />
                        </>
                      ) : (
                        <>
                          {input.isStock ? (
                            <ValuationInputAmount row={row} input={input} />
                          ) : (
                            "Balance"
                          )}{" "}
                          carried forward
                        </>
                      )}
                    </span>
                  </span>
                  <span className="flex shrink-0 flex-col items-end gap-1 sm:flex-row sm:items-center sm:gap-4">
                    <RoundedCurrency
                      value={row.valueInTarget}
                      className="text-sm font-semibold sm:w-36 sm:text-right"
                    />
                    <span className="text-right text-xs sm:w-32 sm:text-sm">
                      {change ? (
                        <RoundedCurrency
                          value={change}
                          options={{ signDisplay: "exceptZero" }}
                          className={cn(
                            change.gt(0) && "text-financial-positive",
                            change.lt(0) && "text-financial-negative",
                            change.eq(0) && "text-muted-foreground",
                          )}
                        />
                      ) : (
                        <span className="text-xs text-muted-foreground">
                          Starting value
                        </span>
                      )}
                    </span>
                  </span>
                  <ChevronDownIcon
                    aria-hidden="true"
                    className={cn(
                      "ml-1 size-4 shrink-0 text-muted-foreground sm:ml-0 sm:mr-1",
                      isExpanded && "rotate-180",
                    )}
                  />
                </button>
                <span className="flex w-8 shrink-0 justify-center">
                  {editable && (
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="size-8"
                          aria-label={`Manage ${month} valuation`}
                        >
                          <MoreHorizontalIcon />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem
                          onClick={() => onEdit({ id: editable })}
                        >
                          Edit valuation
                        </DropdownMenuItem>
                        <DropdownMenuItem
                          className="text-destructive"
                          onClick={() =>
                            confirm({
                              itemType: "value",
                              itemName: month,
                              onConfirm: () =>
                                onDelete({ timestamp: row.timestamp }),
                            })
                          }
                        >
                          Delete valuation
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  )}
                </span>
              </div>
              <div
                id={detailsId}
                hidden={!isExpanded}
                className="border-t bg-muted/25 p-4 sm:px-5"
              >
                {isExpanded && (
                  <ValuationBreakdown
                    row={row}
                    previous={previous}
                    input={input}
                  />
                )}
              </div>
            </div>
          );
        })}
      </div>
      {hasMore && (
        <div
          ref={loadMoreRef}
          className="flex h-14 items-center justify-center"
        >
          <Button
            variant="ghost"
            size="sm"
            disabled={isFetchingMore}
            onClick={onLoadMore}
          >
            {isFetchingMore ? (
              <>
                <Loader2Icon
                  aria-hidden="true"
                  className="size-4 animate-spin"
                />
                Loading more
              </>
            ) : (
              "Load more"
            )}
          </Button>
        </div>
      )}
      {modal}
    </>
  );
}
