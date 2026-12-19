"use client";

import { useState } from "react";
import { SidebarTrigger } from "~/components/ui/sidebar";
import { Archive, ArrowLeft, Plus } from "lucide-react";
import { Button } from "~/components/ui/button";
import { Skeleton } from "~/components/ui/skeleton";
import { Percentage, RoundedCurrency } from "~/components/ui/number";
import { formatComparisonMonth } from "~/utils/date";
import { cn } from "~/lib/utils";
import { DECIMAL_ZERO } from "~/utils/number";
import { api } from "~/trpc/react";
import type Decimal from "decimal.js";
import { CategoryTable } from "./category-table";
import { MonthPicker } from "~/components/ui/month-picker";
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
import { HoldingMobileList } from "./holding-mobile-list";
import { useRouter } from "next/navigation";
import Link from "next/link";

export type Holding = {
  quantityId: string;
  createdById: string;
  timestamp: Date;
  quantity: Decimal | null;
  fxRate: Decimal | null;
  exchangeRateId: string | null;
  valueInTarget: Decimal;
  categoryId: string | null;
  categoryName: string | null;
  brandId?: string | null;
  id: string;
  name: string;
  currency: string;
  stockPrice?: Decimal | null;
  stockPriceId?: string | null;
  stockTicker?: string | null;
  tickerId?: string | null;
  archivedAt: Date | null;
  isLiquid?: boolean | null;
  includeInFire?: boolean | null;
};

export type NetWorthHoldingsProps<T> = {
  holdings: T[];
  isPending: boolean;
  holdingLabel: string;
  holdingLabelPlural: string;
  type: "asset" | "debt";
  date?: Date;
  previousMonth?: Date;
  previousTotal?: Decimal;
  onDateChange?: (date: Date) => void;
  onNewHolding?: () => void;
  onEditHolding: (holding: T) => void;
  onDeleteHolding: (holding: T) => void;
  onArchiveHolding: (holding: T) => void;
  getHoldingDetailUrl: (holding: T) => string;
  archivedOnly?: boolean;
  isHistorical?: boolean;
};

export default function NetWorthHoldings<T extends Holding>({
  holdings,
  isPending,
  holdingLabel,
  holdingLabelPlural,
  type,
  date,
  previousMonth,
  previousTotal,
  onDateChange,
  onNewHolding,
  onEditHolding,
  onDeleteHolding,
  onArchiveHolding,
  getHoldingDetailUrl,
  archivedOnly = false,
  isHistorical = false,
}: NetWorthHoldingsProps<T>) {
  const [holdingToArchive, setHoldingToArchive] = useState<T>();
  const router = useRouter();
  const activeHoldings = isHistorical
    ? holdings.filter((holding) => !holding.valueInTarget.isZero())
    : holdings.filter((holding) => !holding.archivedAt);
  const archivedHoldings = holdings
    .filter((holding) => holding.archivedAt)
    .sort(
      (a, b) => (b.archivedAt?.getTime() ?? 0) - (a.archivedAt?.getTime() ?? 0),
    );

  const { data: categories = [], isPending: isLoadingCategories } =
    api.netWorthCategory.getByType.useQuery({
      type: [type === "asset" ? "ASSET" : "DEBT", "BOTH"],
    });

  const total = activeHoldings.reduce(
    (prev, curr) => (curr.valueInTarget ? prev.plus(curr.valueInTarget) : prev),
    DECIMAL_ZERO,
  );
  const change = previousTotal ? total.minus(previousTotal) : undefined;
  const trend =
    change && previousTotal && !previousTotal.isZero()
      ? change.div(previousTotal.abs())
      : undefined;
  const favorableChange = type === "debt" ? change?.lt(0) : change?.gt(0);
  const title = archivedOnly
    ? `Archived ${holdingLabelPlural.toLocaleLowerCase()}`
    : holdingLabelPlural;
  const holdingToArchiveHasBalance =
    !!holdingToArchive?.quantity && !holdingToArchive.quantity.eq(0);

  return (
    <>
      <main className="flex-1 bg-muted/35">
        <div className="mx-auto w-full max-w-[72rem] px-4 pb-8 sm:px-6 lg:px-8">
          <header className="flex min-h-16 items-center gap-2 pr-12 md:pr-0">
            <SidebarTrigger />
            <h1 className="sr-only">{title}</h1>
            {archivedOnly ? (
              <Button asChild variant="outline" size="sm" className="ml-auto">
                <Link
                  href={`/dashboard/${type === "asset" ? "assets" : "debts"}`}
                >
                  <ArrowLeft /> Back to active
                </Link>
              </Button>
            ) : !isHistorical && onNewHolding ? (
              <Button size="sm" className="ml-auto" onClick={onNewHolding}>
                <Plus /> Add {holdingLabel.toLocaleLowerCase()}
              </Button>
            ) : null}
          </header>

          <div className="space-y-4 sm:pt-3">
            <section
              aria-label={title}
              className="rounded-2xl border bg-card px-4 py-5 sm:px-7 sm:py-6"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-sm font-medium text-muted-foreground">
                  {title}
                </p>
                {!archivedOnly && date && onDateChange && (
                  <MonthPicker
                    value={date}
                    maxMonth={new Date()}
                    className="h-8 w-auto shadow-none"
                    onChange={onDateChange}
                  />
                )}
              </div>
              {!archivedOnly &&
                (isPending ? (
                  <Skeleton className="mt-2 h-10 w-40 sm:h-12" />
                ) : (
                  <p className="mt-2 break-words text-4xl font-semibold leading-none tracking-tight sm:text-5xl">
                    <RoundedCurrency value={total} />
                  </p>
                ))}
              {!archivedOnly &&
                !isPending &&
                change &&
                date &&
                previousMonth && (
                  <p className="mt-3 text-xs text-muted-foreground">
                    <span
                      className={cn(
                        "font-medium",
                        !change.isZero() &&
                          (favorableChange
                            ? "text-financial-positive"
                            : "text-financial-negative"),
                      )}
                    >
                      <RoundedCurrency
                        value={change}
                        options={{ signDisplay: "exceptZero" }}
                      />
                      {trend && (
                        <>
                          {" ("}
                          <Percentage
                            value={trend}
                            options={{
                              signDisplay: "exceptZero",
                              maximumFractionDigits: 1,
                            }}
                            sensitive
                          />
                          {")"}
                        </>
                      )}
                    </span>
                    {type === "debt" ? " owed vs " : " vs "}
                    {formatComparisonMonth(previousMonth, date, {
                      relative: !isHistorical,
                    })}
                  </p>
                )}
            </section>

            {isPending || isLoadingCategories ? (
              <Skeleton
                className="h-52 rounded-2xl"
                role="status"
                aria-label="Loading holdings"
              />
            ) : (
              <>
                {!archivedOnly &&
                  categories
                    .map((category) => {
                      const holdingsForCat = activeHoldings.filter(
                        (holding) => holding.categoryId === category.id,
                      );
                      const total = holdingsForCat.reduce(
                        (prev, curr) =>
                          curr.valueInTarget
                            ? prev.plus(curr.valueInTarget)
                            : prev,
                        DECIMAL_ZERO,
                      );
                      return { category, holdingsForCat, total };
                    })
                    .sort((a, b) => b.total.comparedTo(a.total))
                    .map(({ category, holdingsForCat, total }) => {
                      if (!holdingsForCat.length) return null;
                      return (
                        <CategoryTable
                          key={category.id}
                          holdings={holdingsForCat}
                          category={category}
                          total={total}
                          onArchiveHolding={setHoldingToArchive}
                          onDeleteHolding={onDeleteHolding}
                          onEditHolding={onEditHolding}
                          getHoldingDetailUrl={getHoldingDetailUrl}
                          type={type}
                          readOnly={isHistorical}
                        />
                      );
                    })}

                {!archivedOnly && activeHoldings.length === 0 && (
                  <div className="rounded-2xl border bg-card px-6 py-8 text-center text-sm text-muted-foreground">
                    {isHistorical
                      ? `No ${holdingLabelPlural.toLocaleLowerCase()} for this month.`
                      : `No active ${holdingLabelPlural.toLocaleLowerCase()}.`}
                  </div>
                )}

                {!archivedOnly &&
                  !isHistorical &&
                  archivedHoldings.length > 0 && (
                    <div className="flex justify-end">
                      <Button asChild variant="ghost" size="sm">
                        <Link
                          href={`/dashboard/${type === "asset" ? "assets" : "debts"}/archived`}
                          className="text-muted-foreground"
                        >
                          <Archive /> Archived ({archivedHoldings.length})
                        </Link>
                      </Button>
                    </div>
                  )}

                {archivedOnly && (
                  <section>
                    {archivedHoldings.length > 0 ? (
                      <HoldingMobileList
                        holdings={archivedHoldings}
                        type={type}
                        archivedView
                        onHoldingClick={(holding) =>
                          router.push(getHoldingDetailUrl(holding))
                        }
                        onEditHolding={onEditHolding}
                        onDeleteHolding={onDeleteHolding}
                        onArchiveHolding={onArchiveHolding}
                      />
                    ) : (
                      <div className="rounded-2xl border bg-card px-6 py-8 text-center text-sm text-muted-foreground">
                        No archived {holdingLabelPlural.toLocaleLowerCase()}.
                      </div>
                    )}
                  </section>
                )}
              </>
            )}
          </div>
        </div>
      </main>

      <AlertDialog
        open={!!holdingToArchive}
        onOpenChange={(open) => !open && setHoldingToArchive(undefined)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {holdingToArchiveHasBalance
                ? `Change ${holdingToArchive?.name} to zero and archive?`
                : `Archive ${holdingToArchive?.name}?`}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {holdingToArchiveHasBalance && (
                <>A zero valuation will be recorded for the current month. </>
              )}
              This {holdingLabel.toLocaleLowerCase()} will be removed from your
              active portfolio and totals. You can restore it at any time.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (holdingToArchive) onArchiveHolding(holdingToArchive);
                setHoldingToArchive(undefined);
              }}
            >
              {holdingToArchiveHasBalance
                ? "Change to zero and archive"
                : "Archive"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
