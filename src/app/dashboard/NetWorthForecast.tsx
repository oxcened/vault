"use client";

import { api } from "~/trpc/react";
import { DECIMAL_ZERO } from "~/utils/number";
import { RoundedCurrency } from "~/components/ui/number";
import { cn } from "~/lib/utils";

export default function NetWorthForecast() {
  const { data } = api.dashboard.getSummary.useQuery();
  const averageMonthlyCashFlow =
    data?.cashFlowAvgLast6Months.netFlow ?? DECIMAL_ZERO;
  const projectedChange = averageMonthlyCashFlow.mul(12);

  const netWorthForecast =
    data?.netWorth?.netValue.plus(projectedChange) ?? DECIMAL_ZERO;

  if (!data?.netWorth) return null;

  return (
    <div className="min-w-0 px-4 py-4 sm:px-5">
      <div>
        <h3 className="text-sm font-medium">12-month projection</h3>
        <p className="text-xs text-muted-foreground">Estimated net worth</p>
      </div>
      <p className="mt-4 break-words text-2xl font-semibold tracking-tight">
        <RoundedCurrency value={netWorthForecast} />
      </p>

      <div className="mt-4 grid grid-cols-2 gap-4">
        <div className="min-w-0">
          <p className="text-xs text-muted-foreground">Projected change</p>
          <p
            className={cn(
              "mt-1 break-words text-sm font-medium",
              projectedChange.gt(0) && "text-financial-positive",
              projectedChange.lt(0) && "text-financial-negative",
            )}
          >
            <RoundedCurrency
              value={projectedChange}
              options={{ signDisplay: "always" }}
            />
          </p>
        </div>
        <div className="min-w-0">
          <p className="text-xs text-muted-foreground">Monthly average</p>
          <p className="mt-1 break-words text-sm font-medium">
            <RoundedCurrency value={averageMonthlyCashFlow} />
          </p>
        </div>
      </div>

      <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
        Assumes your six-month average cash flow continues.
      </p>
    </div>
  );
}
