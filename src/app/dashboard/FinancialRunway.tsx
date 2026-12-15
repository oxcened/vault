"use client";

import { api } from "~/trpc/react";
import { Duration } from "luxon";
import { DECIMAL_ZERO } from "~/utils/number";
import { usePrivacy } from "~/components/privacy";
import { RoundedCurrency } from "~/components/ui/number";
import Link from "next/link";
import { Info, Settings } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { AmountInput } from "~/components/ui/amount-input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "~/components/ui/dialog";
import { Label } from "~/components/ui/label";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "~/components/ui/popover";
import { APP_CURRENCY } from "~/constants";
import { Button } from "~/components/ui/button";

export default function FinancialRunway() {
  const { data } = api.dashboard.getSummary.useQuery();
  const { mode } = usePrivacy();
  const utils = api.useUtils();
  const settings = api.netWorthOverview.getCashRunwaySettings.useQuery();
  const [open, setOpen] = useState(false);
  const [expenseInput, setExpenseInput] = useState("");
  const save = api.netWorthOverview.saveCashRunwaySettings.useMutation({
    onSuccess: (saved) => {
      utils.netWorthOverview.getCashRunwaySettings.setData(undefined, saved);
      setOpen(false);
      toast.success("Cash runway settings saved.");
    },
    onError: (error) => toast.error(error.message),
  });

  const averageMonthlyExpenses =
    data?.cashFlowAvgLast6Months.expenses ?? DECIMAL_ZERO;
  const liquidAssets = data?.liquidAssets ?? DECIMAL_ZERO;
  const customMonthlyExpenses = settings.data?.cashRunwayMonthlyExpenses;
  const monthlyExpenses = customMonthlyExpenses ?? averageMonthlyExpenses;
  const hasMonthlyExpenses = monthlyExpenses.gt(0);
  const hasLiquidAssets = liquidAssets.gt(0);

  if (!data?.netWorth) return null;

  const monthsOfRunway = hasMonthlyExpenses
    ? liquidAssets.div(monthlyExpenses)
    : DECIMAL_ZERO;

  const runwayDuration = Duration.fromObject({
    months: monthsOfRunway.toNumber(),
  }).shiftTo("years", "months", "days");

  let formattedRunwayDuration = "Less than a day";

  function formatDurationUnit(value: number, unit: string): string {
    const floored = Math.floor(value);
    return `${floored} ${unit}${floored !== 1 ? "s" : ""}`;
  }

  if (hasLiquidAssets && hasMonthlyExpenses && runwayDuration.years >= 1) {
    formattedRunwayDuration = formatDurationUnit(runwayDuration.years, "year");
    if (runwayDuration.months >= 1) {
      formattedRunwayDuration += ` ${formatDurationUnit(runwayDuration.months, "month")}`;
    }
  } else if (
    hasLiquidAssets &&
    hasMonthlyExpenses &&
    runwayDuration.months >= 1
  ) {
    formattedRunwayDuration = formatDurationUnit(
      runwayDuration.months,
      "month",
    );
  } else if (
    hasLiquidAssets &&
    hasMonthlyExpenses &&
    runwayDuration.days >= 1
  ) {
    formattedRunwayDuration = formatDurationUnit(runwayDuration.days, "day");
  }

  return (
    <section
      aria-labelledby="cash-runway-heading"
      className="min-w-0 overflow-hidden rounded-2xl border bg-card"
    >
      <div className="flex items-start justify-between gap-3 px-4 py-4 sm:px-7">
        <div>
          <h2 id="cash-runway-heading" className="text-sm font-semibold">
            Cash runway
          </h2>
          <p className="mt-1 text-xs text-muted-foreground">
            How long liquid holdings could cover expenses
          </p>
        </div>
        <Button
          variant="outline"
          size="icon"
          className="size-8 shrink-0 shadow-none"
          aria-label="Edit cash runway"
          title="Edit cash runway"
          disabled={!settings.data}
          onClick={() => {
            setExpenseInput(customMonthlyExpenses?.toFixed() ?? "");
            setOpen(true);
          }}
        >
          <Settings aria-hidden="true" />
        </Button>
      </div>
      {settings.isPending ? (
        <p className="px-4 pb-4 text-sm text-muted-foreground sm:px-7">
          Loading runway settings…
        </p>
      ) : !settings.data ? (
        <p className="px-4 pb-4 text-sm text-muted-foreground sm:px-7">
          Couldn’t load runway settings.{" "}
          <button
            type="button"
            className="underline underline-offset-4"
            onClick={() => void settings.refetch()}
          >
            Try again
          </button>
        </p>
      ) : hasLiquidAssets && hasMonthlyExpenses && mode === "off" ? (
        <p className="break-words px-4 pb-4 text-2xl font-semibold tabular-nums tracking-tight sm:px-7">
          {formattedRunwayDuration}
        </p>
      ) : (
        <p className="px-4 pb-4 text-sm text-muted-foreground sm:px-7">
          {!hasLiquidAssets
            ? "No liquid assets."
            : !hasMonthlyExpenses
              ? "Add expense history to calculate your runway."
              : "Runway is hidden in privacy mode."}
        </p>
      )}

      <div className="border-t bg-muted/25 px-4 py-3.5 sm:px-7">
        <dl className="grid grid-cols-2 gap-3">
          <div className="min-w-0">
            <dt className="text-xs text-muted-foreground">
              <Popover>
                <PopoverTrigger className="inline-flex items-center gap-1 rounded-sm underline-offset-4 hover:text-foreground hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                  Liquid assets
                  <Info aria-hidden="true" className="size-3" />
                </PopoverTrigger>
                <PopoverContent
                  align="start"
                  aria-label="How liquid assets are calculated"
                  className="max-w-[calc(100vw-2rem)] p-3 text-xs leading-relaxed"
                >
                  Vault adds up the values of assets marked as liquid for your
                  latest net worth month. It converts them to your main currency
                  before adding them together.
                </PopoverContent>
              </Popover>
            </dt>
            <dd className="mt-0.5 break-words text-sm font-semibold">
              <RoundedCurrency value={liquidAssets} />
            </dd>
          </div>
          <div className="min-w-0">
            <dt className="text-xs text-muted-foreground">
              {customMonthlyExpenses
                ? "Custom monthly expenses"
                : "Avg. monthly expenses"}
            </dt>
            <dd className="mt-0.5 break-words text-sm font-semibold">
              <RoundedCurrency
                value={settings.data ? monthlyExpenses : undefined}
              />
            </dd>
          </div>
        </dl>
        {settings.data && hasMonthlyExpenses && (
          <p className="mt-3 text-xs text-muted-foreground">
            {customMonthlyExpenses
              ? "Based on your custom monthly expenses."
              : "Based on your six-month average expenses."}
          </p>
        )}
      </div>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Edit cash runway</DialogTitle>
            <DialogDescription>
              Choose the monthly expenses used to estimate your runway.
            </DialogDescription>
          </DialogHeader>
          <form
            className="space-y-4"
            onSubmit={(event) => {
              event.preventDefault();
              if (
                save.isPending ||
                (expenseInput !== "" && !(Number(expenseInput) > 0))
              )
                return;
              save.mutate({
                monthlyExpenses: expenseInput
                  ? expenseInput.replace(/\.$/, "")
                  : null,
              });
            }}
          >
            <div className="space-y-2">
              <Label htmlFor="cash-runway-monthly-expenses">
                Custom monthly expenses
              </Label>
              <AmountInput
                id="cash-runway-monthly-expenses"
                currency={APP_CURRENCY}
                value={expenseInput}
                onValueChange={setExpenseInput}
                maxFractionDigits={2}
                aria-describedby="cash-runway-average"
              />
              <p
                id="cash-runway-average"
                className="text-xs text-muted-foreground"
              >
                Leave blank to use your Vault average
                {averageMonthlyExpenses.gt(0) && (
                  <>
                    {" "}
                    of <RoundedCurrency value={averageMonthlyExpenses} /> per
                    month
                  </>
                )}
                .
              </p>
              {expenseInput && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setExpenseInput("")}
                >
                  Use Vault average
                </Button>
              )}
            </div>
            <DialogFooter>
              <Button asChild variant="outline">
                <Link href="/dashboard/assets">Manage liquid assets</Link>
              </Button>
              <Button
                type="submit"
                disabled={
                  save.isPending ||
                  (expenseInput !== "" && !(Number(expenseInput) > 0))
                }
              >
                Save
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </section>
  );
}
