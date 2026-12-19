import {
  ArchiveIcon,
  ChevronDown,
  Droplets,
  MoreHorizontalIcon,
  Pencil,
  RotateCcw,
  Trash2,
} from "lucide-react";
import { RoundedCurrency, RoundedNumber } from "~/components/ui/number";
import { formatDate } from "~/utils/date";
import type { Holding } from "./net-worth-holdings";
import { HoldingIcon } from "./holding-icon";
import { Button } from "../ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "../ui/dropdown-menu";

type HoldingListProps<T extends Holding> = {
  holdings: T[];
  type: "asset" | "debt";
  isStock?: boolean;
  onHoldingClick: (holding: T) => void;
  onEditHolding: (holding: T) => void;
  onDeleteHolding: (holding: T) => void;
  onArchiveHolding: (holding: T) => void;
  archivedView?: boolean;
  embedded?: boolean;
  readOnly?: boolean;
};

export function HoldingMobileList<T extends Holding>({
  holdings,
  type,
  isStock,
  onHoldingClick,
  onEditHolding,
  onDeleteHolding,
  onArchiveHolding,
  archivedView = false,
  embedded = false,
  readOnly = false,
}: HoldingListProps<T>) {
  return (
    <div
      className={
        embedded ? "border-t" : "overflow-hidden rounded-2xl border bg-card"
      }
    >
      {holdings.map((holding) => {
        const hasBalance = !!holding.quantity && !holding.quantity.eq(0);

        return (
          <div
            key={holding.id}
            className="group flex items-center gap-3 border-b px-4 py-3 transition-colors last:border-b-0 hover:bg-muted/40 sm:px-5"
          >
            <button
              type="button"
              className="flex min-w-0 flex-1 items-center gap-3 text-left"
              onClick={() => onHoldingClick(holding)}
              aria-label={`View ${holding.name}`}
            >
              <HoldingIcon
                brandId={holding.brandId}
                category={holding.categoryName ?? "Other"}
                type={type}
                neutral
              />
              <span className="min-w-0 flex-1">
                <span className="flex min-w-0 items-center gap-1.5">
                  <span className="truncate text-sm font-medium">
                    {holding.name}
                  </span>
                  {!readOnly && holding.archivedAt && (
                    <ArchiveIcon className="size-3.5 shrink-0 text-muted-foreground" />
                  )}
                </span>
                <span className="mt-0.5 flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground">
                  {archivedView && holding.archivedAt && (
                    <span>
                      Archived{" "}
                      {formatDate({
                        date: holding.archivedAt,
                        options: {
                          month: "short",
                          day: "numeric",
                          year: "numeric",
                        },
                      })}
                    </span>
                  )}
                  {!archivedView && type === "asset" && holding.isLiquid && (
                    <span className="flex shrink-0 items-center gap-1">
                      <Droplets className="size-3" /> Liquid
                    </span>
                  )}
                  {!archivedView && isStock && holding.quantity && (
                    <>
                      {type === "asset" && holding.isLiquid && (
                        <span aria-hidden="true">·</span>
                      )}
                      <span className="hidden truncate sm:inline">
                        <RoundedNumber value={holding.quantity} /> ×{" "}
                        {holding.stockPrice ? (
                          <RoundedCurrency
                            value={holding.stockPrice}
                            options={{ currency: holding.currency }}
                          />
                        ) : (
                          "no price"
                        )}
                      </span>
                      <span className="truncate sm:hidden">
                        <RoundedNumber value={holding.quantity} /> units
                      </span>
                    </>
                  )}
                  {!archivedView &&
                    !readOnly &&
                    !isStock &&
                    holding.timestamp &&
                    !(type === "asset" && holding.isLiquid) && (
                      <span>
                        Updated{" "}
                        {formatDate({
                          date: holding.timestamp,
                          options: {
                            month: "short",
                            year: "numeric",
                            timeZone: "UTC",
                          },
                        })}
                      </span>
                    )}
                </span>
              </span>
            </button>

            {!archivedView && (
              <button
                type="button"
                className="shrink-0 text-right"
                onClick={() => onHoldingClick(holding)}
              >
                <RoundedCurrency
                  value={holding.valueInTarget}
                  className="block text-sm"
                />
                {!readOnly &&
                  holding.timestamp &&
                  (isStock === true || holding.isLiquid === true) && (
                    <span className="mt-0.5 hidden text-xs text-muted-foreground md:block">
                      Updated{" "}
                      {formatDate({
                        date: holding.timestamp,
                        options: {
                          month: "short",
                          year: "numeric",
                          timeZone: "UTC",
                        },
                      })}
                    </span>
                  )}
              </button>
            )}

            {!readOnly && (
              <div className="flex shrink-0">
                {archivedView && (
                  <Button
                    size="sm"
                    className="h-8 rounded-r-none px-3"
                    onClick={() => onArchiveHolding(holding)}
                  >
                    <RotateCcw /> Restore
                  </Button>
                )}
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button
                      variant={archivedView ? "default" : "ghost"}
                      size="icon"
                      className={
                        archivedView
                          ? "size-8 rounded-l-none border-l border-primary-foreground/20"
                          : "size-8"
                      }
                    >
                      {archivedView ? <ChevronDown /> : <MoreHorizontalIcon />}
                      <span className="sr-only">Holding actions</span>
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem onClick={() => onEditHolding(holding)}>
                      <Pencil /> Edit
                    </DropdownMenuItem>
                    {!archivedView && (
                      <>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem
                          onClick={() => onArchiveHolding(holding)}
                        >
                          {hasBalance
                            ? "Change to zero and archive"
                            : "Archive"}
                        </DropdownMenuItem>
                      </>
                    )}
                    <DropdownMenuItem
                      className="text-destructive focus:text-destructive"
                      onClick={() => onDeleteHolding(holding)}
                    >
                      <Trash2 /> Delete
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
