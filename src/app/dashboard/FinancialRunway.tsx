"use client";

import { api } from "~/trpc/react";
import { Duration } from "luxon";
import { DECIMAL_ZERO } from "~/utils/number";
import { usePrivacy } from "~/components/privacy";
import { cn } from "~/lib/utils";
import { RoundedCurrency } from "~/components/ui/number";
import Link from "next/link";

export default function FinancialRunway() {
  const { data } = api.dashboard.getSummary.useQuery();
  const { mode } = usePrivacy();

  const averageMonthlyExpenses =
    data?.cashFlowAvgLast6Months.expenses ?? DECIMAL_ZERO;
  const liquidAssets = data?.liquidAssets ?? DECIMAL_ZERO;
  const hasExpenseHistory = averageMonthlyExpenses.gt(0);
  const hasLiquidAssets = liquidAssets.gt(0);

  if (!data?.netWorth) return null;

  const monthsOfRunway = hasExpenseHistory
    ? liquidAssets.div(averageMonthlyExpenses)
    : DECIMAL_ZERO;

  const runwayDuration = Duration.fromObject({
    months: monthsOfRunway.toNumber(),
  }).shiftTo("years", "months", "days");

  let formattedRunwayDuration = !hasLiquidAssets
    ? "Not set up"
    : !hasExpenseHistory
      ? "Unavailable"
      : "Less than a day";

  function formatDurationUnit(value: number, unit: string): string {
    const floored = Math.floor(value);
    return `${floored} ${unit}${floored !== 1 ? "s" : ""}`;
  }

  if (hasLiquidAssets && hasExpenseHistory && runwayDuration.years >= 1) {
    formattedRunwayDuration = formatDurationUnit(runwayDuration.years, "year");
    if (runwayDuration.months >= 1) {
      formattedRunwayDuration += ` ${formatDurationUnit(runwayDuration.months, "month")}`;
    }
  } else if (
    hasLiquidAssets &&
    hasExpenseHistory &&
    runwayDuration.months >= 1
  ) {
    formattedRunwayDuration = formatDurationUnit(
      runwayDuration.months,
      "month",
    );
  } else if (hasLiquidAssets && hasExpenseHistory && runwayDuration.days >= 1) {
    formattedRunwayDuration = formatDurationUnit(runwayDuration.days, "day");
  }

  const runwayProgress = Math.min((monthsOfRunway.toNumber() / 24) * 100, 100);

  return (
    <div className="min-w-0 px-4 py-4 sm:px-5">
      <div>
        <h3 className="text-sm font-medium">Cash runway</h3>
        <p className="text-xs text-muted-foreground">
          How long liquid holdings could cover expenses
        </p>
      </div>
      <p
        className={cn(
          "mt-4 break-words text-2xl font-semibold tabular-nums tracking-tight",
          hasLiquidAssets && hasExpenseHistory && mode !== "off" && "blur-md",
        )}
      >
        {formattedRunwayDuration}
      </p>

      <div className="mt-4 grid grid-cols-2 gap-4">
        <div className="min-w-0">
          <p className="text-xs text-muted-foreground">Liquid assets</p>
          <p className="mt-1 break-words text-sm font-medium">
            <RoundedCurrency value={liquidAssets} />
          </p>
        </div>
        <div className="min-w-0">
          <p className="text-xs text-muted-foreground">Monthly expenses</p>
          <p className="mt-1 break-words text-sm font-medium">
            <RoundedCurrency value={averageMonthlyExpenses} />
          </p>
        </div>
      </div>

      <div className="mt-3">
        <div className="h-1.5 overflow-hidden rounded-full bg-muted">
          <div
            className="h-full rounded-full bg-[var(--chart-1)]"
            style={{ width: `${runwayProgress}%` }}
          />
        </div>
        <div className="mt-1.5 flex justify-between text-[10px] text-muted-foreground">
          <span>Now</span>
          <span>12 months</span>
          <span>24+ months</span>
        </div>
      </div>

      <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
        {!hasLiquidAssets ? (
          <>
            <Link
              href="/dashboard/assets"
              className="font-medium text-foreground underline-offset-4 hover:underline"
            >
              Mark liquid assets
            </Link>{" "}
            to calculate your runway.
          </>
        ) : !hasExpenseHistory ? (
          "Add expense history to calculate your runway."
        ) : (
          "Based on your six-month average expenses."
        )}
      </p>
    </div>
  );
}
