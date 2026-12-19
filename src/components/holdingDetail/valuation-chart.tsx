import { useId, useState, type ReactNode } from "react";
import { Area, AreaChart, CartesianGrid, XAxis, YAxis } from "recharts";
import { XIcon } from "lucide-react";
import { usePrivacy } from "~/components/privacy";
import { Button } from "~/components/ui/button";
import {
  type ChartConfig,
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
} from "~/components/ui/chart";
import { APP_CURRENCY } from "~/constants";
import { formatNumber } from "~/utils/number";
import type { HistoryRange, ValueHistoryRow } from "./holding-detail";
import { ValuationBreakdown, type ValuationInput } from "./valuation-breakdown";
import { formatSnapshotMonth } from "./value-history";

const chartConfig = {
  value: { label: "Value", color: "var(--chart-3)" },
} satisfies ChartConfig;

function getMonthIndex(timestamp: Date) {
  return timestamp.getUTCFullYear() * 12 + timestamp.getUTCMonth();
}

function formatMonthIndex(
  month: number,
  year: "numeric" | "2-digit" = "numeric",
) {
  return formatSnapshotMonth(
    new Date(Date.UTC(Math.floor(month / 12), month % 12, 1)),
    year,
  );
}

type ChartPoint = {
  month: number;
  value: number;
  row?: ValueHistoryRow;
  previous?: ValueHistoryRow;
};

export function ValuationChart({
  range,
  onRangeChange,
  history,
  nextRow,
  input,
  loading,
}: {
  range: HistoryRange;
  onRangeChange: (range: HistoryRange) => void;
  history?: ValueHistoryRow[];
  nextRow?: ValueHistoryRow;
  input: ValuationInput;
  loading: ReactNode;
}) {
  const { mode } = usePrivacy();
  const [selectedMonth, setSelectedMonth] = useState<number>();
  const detailsId = useId();
  const newest = history?.[0];
  const monthLimit = range === "6M" ? 6 : 12;
  const firstMonth =
    newest && range !== "ALL"
      ? getMonthIndex(newest.timestamp) - monthLimit + 1
      : -Infinity;
  const chartData = history
    ?.flatMap<ChartPoint>((row, index) => {
      const month = getMonthIndex(row.timestamp);
      if (month < firstMonth) return [];

      const previous = history[index + 1] ?? nextRow;
      const point = {
        month,
        value: row.valueInTarget.toNumber(),
        row,
        previous,
      };
      if (previous) {
        const previousMonth = getMonthIndex(previous.timestamp);
        if (previousMonth >= firstMonth && month - previousMonth > 1) {
          // Hold the previous value through the last missing month.
          return [
            point,
            { month: month - 1, value: previous.valueInTarget.toNumber() },
          ];
        }
      }
      return [point];
    })
    .toReversed();
  const selected = chartData?.find((point) => point.month === selectedMonth);
  const hasGaps = chartData?.some((point) => !point.row);

  return (
    <div className="mt-5 border-t pt-4 sm:mt-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-medium">Value over time</h2>
        <div
          className="flex rounded-md border p-0.5"
          role="group"
          aria-label="Chart range"
        >
          {(["6M", "1Y", "ALL"] as const).map((option) => (
            <Button
              key={option}
              variant={range === option ? "secondary" : "ghost"}
              size="sm"
              className="h-7 px-2.5"
              aria-pressed={range === option}
              onClick={() => onRangeChange(option)}
            >
              {option}
            </Button>
          ))}
        </div>
      </div>
      {chartData ? (
        <ChartContainer config={chartConfig} className="h-44 w-full sm:h-60">
          <AreaChart data={chartData} margin={{ left: 6, right: 12, top: 8 }}>
            <CartesianGrid vertical={false} />
            <XAxis
              dataKey="month"
              type="number"
              domain={["dataMin", "dataMax"]}
              allowDecimals={false}
              tickFormatter={(month: number) =>
                formatMonthIndex(month, "2-digit")
              }
              tickLine={false}
              axisLine={false}
              tickMargin={8}
              minTickGap={24}
            />
            <YAxis
              tickLine={false}
              axisLine={false}
              tickMargin={8}
              width={64}
              tickFormatter={(value: number) =>
                mode === "off"
                  ? formatNumber({
                      value,
                      options: {
                        style: "currency",
                        currency: APP_CURRENCY,
                        maximumFractionDigits: 0,
                        notation: "compact",
                      },
                    })
                  : "••••"
              }
            />
            <ChartTooltip
              cursor={false}
              content={({ active, label, payload }) => (
                <ChartTooltipContent
                  active={active}
                  payload={payload}
                  labelFormatter={() =>
                    typeof label === "number" ? formatMonthIndex(label) : null
                  }
                />
              )}
            />
            <Area
              dataKey="value"
              type="linear"
              stroke="var(--color-value)"
              strokeWidth={2}
              fill="var(--color-value)"
              fillOpacity={0.1}
              isAnimationActive={false}
              activeDot={{ pointerEvents: "none" }}
              dot={({
                cx,
                cy,
                payload,
              }: {
                cx?: number;
                cy?: number;
                payload: ChartPoint;
              }) =>
                payload.row && cx != null && cy != null ? (
                  <g
                    key={payload.month}
                    role="button"
                    tabIndex={0}
                    aria-label={`View ${formatMonthIndex(payload.month)} valuation`}
                    aria-pressed={selectedMonth === payload.month}
                    aria-controls={
                      selectedMonth === payload.month ? detailsId : undefined
                    }
                    className="group cursor-pointer outline-none"
                    onClick={() => setSelectedMonth(payload.month)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter" || event.key === " ") {
                        event.preventDefault();
                        setSelectedMonth(payload.month);
                      }
                    }}
                  >
                    <circle cx={cx} cy={cy} r={10} fill="transparent" />
                    <circle
                      cx={cx}
                      cy={cy}
                      r={4}
                      fill="var(--color-value)"
                      className="opacity-0 group-focus-visible:stroke-foreground group-focus-visible:stroke-2 group-focus-visible:opacity-100"
                    />
                  </g>
                ) : (
                  <g key={payload.month} />
                )
              }
            />
          </AreaChart>
        </ChartContainer>
      ) : (
        <div className="flex h-44 items-center justify-center sm:h-60">
          {loading}
        </div>
      )}
      {hasGaps && (
        <p className="mt-1 text-xs text-muted-foreground">
          Months without a snapshot use the last known value.
        </p>
      )}
      {selected?.row && (
        <section
          id={detailsId}
          aria-label="Selected chart valuation"
          className="mt-3 rounded-xl border bg-muted/25 px-4 pb-4"
        >
          <div className="flex min-h-12 items-center justify-between gap-2">
            <h3 className="text-sm font-semibold">
              {formatMonthIndex(selected.month)}
            </h3>
            <Button
              variant="ghost"
              size="icon"
              className="size-8"
              aria-label="Close chart valuation"
              onClick={() => setSelectedMonth(undefined)}
            >
              <XIcon />
            </Button>
          </div>
          <ValuationBreakdown
            row={selected.row}
            previous={selected.previous}
            input={input}
          />
        </section>
      )}
    </div>
  );
}
