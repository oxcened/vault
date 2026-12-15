"use client";

import { Settings } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { usePrivacy } from "~/components/privacy";
import { AmountInput } from "~/components/ui/amount-input";
import { Button } from "~/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "~/components/ui/dialog";
import { Input } from "~/components/ui/input";
import { Label } from "~/components/ui/label";
import { Percentage, RoundedCurrency } from "~/components/ui/number";
import { Skeleton } from "~/components/ui/skeleton";
import { APP_CURRENCY } from "~/constants";
import { api } from "~/trpc/react";
import { formatDate } from "~/utils/date";
import { formatNumber } from "~/utils/number";
import { averageMonthlyGain, projectGoalDate } from "./goal-projection";

type History = Parameters<typeof projectGoalDate>[0];

export function NetWorthGoalCard({ history }: { history: History }) {
  const {
    data: goal,
    isPending,
    isError,
  } = api.netWorthOverview.getGoal.useQuery();
  const utils = api.useUtils();
  const { mode } = usePrivacy();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [target, setTarget] = useState("");
  const [monthlyGain, setMonthlyGain] = useState("");
  const save = api.netWorthOverview.saveGoal.useMutation({
    onSuccess: (saved) => {
      utils.netWorthOverview.getGoal.setData(undefined, saved);
      setOpen(false);
      toast.success("Net worth goal saved.");
    },
    onError: (error) => toast.error(error.message),
  });

  if (isPending)
    return (
      <Skeleton
        className="h-20 rounded-2xl"
        aria-label="Loading net worth goal"
        role="status"
      />
    );

  const latest = history.at(-1);
  const reached = goal && latest?.netValue.gte(goal.target);
  const progress =
    goal && latest
      ? Math.max(0, Math.min(1, latest.netValue.div(goal.target).toNumber()))
      : undefined;
  const remaining =
    goal && latest ? goal.target.minus(latest.netValue) : undefined;
  const vaultAverage =
    open || (goal && !goal.monthlyGain) ? averageMonthlyGain(history) : null;
  const projection = goal
    ? projectGoalDate(history, goal.target, undefined, goal.monthlyGain)
    : null;
  const showYears = projection !== null && projection.monthsRemaining >= 24;

  return (
    <section
      aria-labelledby="net-worth-goal-heading"
      className="min-w-0 overflow-hidden rounded-2xl border bg-card"
    >
      <div className="flex items-start justify-between gap-3 px-4 py-4 sm:px-7">
        <div className="min-w-0">
          <h2
            id="net-worth-goal-heading"
            className="break-words text-sm font-semibold"
          >
            {goal?.name ?? "Net worth goal"}
          </h2>
          {isError ? (
            <p className="mt-1 text-xs text-muted-foreground">
              Couldn’t load your goal.
            </p>
          ) : (
            goal && (
              <p className="mt-1 text-xs text-muted-foreground">
                <RoundedCurrency value={goal.target} /> target
              </p>
            )
          )}
        </div>
        {!isError && (
          <Button
            variant="outline"
            size="icon"
            className="size-8 shrink-0 shadow-none"
            aria-label={goal ? "Edit goal" : "Set goal"}
            title={goal ? "Edit goal" : "Set goal"}
            onClick={() => {
              setName(goal?.name ?? "Half a million");
              setTarget(goal?.target.toFixed() ?? "500000");
              setMonthlyGain(goal?.monthlyGain?.toFixed() ?? "");
              setOpen(true);
            }}
          >
            <Settings aria-hidden="true" />
          </Button>
        )}
      </div>

      {goal &&
        (progress === undefined ? (
          <p className="px-4 pb-4 text-sm text-muted-foreground sm:px-7">
            Progress will appear after your first net worth snapshot.
          </p>
        ) : mode !== "off" ? (
          <p className="px-4 pb-4 text-sm text-muted-foreground sm:px-7">
            Progress and projected date are hidden in privacy mode.
          </p>
        ) : (
          <>
            <div className="space-y-2 px-4 pb-4 sm:px-7">
              <div
                role="progressbar"
                aria-label="Net worth goal progress"
                aria-valuenow={Math.round(progress * 100)}
                className="h-2 overflow-hidden rounded-full bg-muted"
              >
                <div
                  className="h-full rounded-full bg-[var(--chart-1)]"
                  style={{ width: `${progress * 100}%` }}
                />
              </div>
              <p className="flex flex-wrap justify-between gap-x-3 gap-y-1 text-xs text-muted-foreground">
                <Percentage value={progress} />
                <span>
                  {reached ? (
                    "Goal reached"
                  ) : (
                    <>
                      <RoundedCurrency value={remaining} /> remaining
                    </>
                  )}
                </span>
              </p>
            </div>
            {!reached && (
              <div className="border-t bg-muted/25 px-4 py-3.5 sm:px-7">
                {projection ? (
                  <>
                    <dl className="grid grid-cols-2 gap-3">
                      <div>
                        <dt className="text-xs text-muted-foreground">
                          Projected
                        </dt>
                        <dd className="mt-0.5 text-sm font-semibold">
                          {formatDate({
                            date: projection.date,
                            options: {
                              month: "long",
                              year: "numeric",
                              timeZone: "UTC",
                            },
                          })}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-xs text-muted-foreground">
                          {showYears ? "Years remaining" : "Months remaining"}
                        </dt>
                        <dd className="mt-0.5 text-sm font-semibold">
                          {showYears
                            ? formatNumber({
                                value: projection.monthsRemaining / 12,
                                options: { maximumFractionDigits: 1 },
                              })
                            : projection.monthsRemaining}
                        </dd>
                      </div>
                    </dl>
                    <p className="mt-3 text-xs text-muted-foreground">
                      {goal.monthlyGain ? (
                        <>
                          Based on a custom gain of{" "}
                          <RoundedCurrency value={goal.monthlyGain} /> per
                          month.
                        </>
                      ) : (
                        <>
                          Based on your Vault average
                          {vaultAverage && (
                            <>
                              {" "}
                              of <RoundedCurrency value={vaultAverage} /> per
                              month
                            </>
                          )}
                          .
                        </>
                      )}
                    </p>
                  </>
                ) : (
                  <p className="text-xs text-muted-foreground">
                    No projected date from recent snapshots.
                  </p>
                )}
              </div>
            )}
          </>
        ))}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>
              {goal ? "Edit net worth goal" : "Set a net worth goal"}
            </DialogTitle>
          </DialogHeader>
          <form
            className="space-y-4"
            onSubmit={(event) => {
              event.preventDefault();
              save.mutate({
                name,
                target: target.replace(/\.$/, ""),
                monthlyGain: monthlyGain
                  ? monthlyGain.replace(/\.$/, "")
                  : null,
              });
            }}
          >
            <div className="space-y-2">
              <Label htmlFor="net-worth-goal-name">Goal name</Label>
              <Input
                id="net-worth-goal-name"
                placeholder="Half a million"
                maxLength={64}
                required
                value={name}
                onChange={(event) => setName(event.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="net-worth-goal-target">Target amount</Label>
              <AmountInput
                id="net-worth-goal-target"
                currency={APP_CURRENCY}
                value={target}
                onValueChange={setTarget}
                maxFractionDigits={2}
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="net-worth-goal-monthly-gain">
                Custom monthly gain
              </Label>
              <AmountInput
                id="net-worth-goal-monthly-gain"
                currency={APP_CURRENCY}
                value={monthlyGain}
                onValueChange={setMonthlyGain}
                maxFractionDigits={2}
                aria-describedby="net-worth-goal-average"
              />
              <p
                id="net-worth-goal-average"
                className="text-xs text-muted-foreground"
              >
                Leave blank to use your Vault average
                {vaultAverage ? (
                  <>
                    {" "}
                    (<RoundedCurrency value={vaultAverage} /> per month)
                  </>
                ) : null}
                .
              </p>
              {monthlyGain && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setMonthlyGain("")}
                >
                  Use Vault average
                </Button>
              )}
            </div>
            <DialogFooter>
              <Button
                type="submit"
                disabled={
                  !name.trim() ||
                  !(Number(target) > 0) ||
                  (monthlyGain !== "" && !(Number(monthlyGain) > 0)) ||
                  save.isPending
                }
              >
                Save goal
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </section>
  );
}
