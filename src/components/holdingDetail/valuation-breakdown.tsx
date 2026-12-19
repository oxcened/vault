import { Currency, Number } from "~/components/ui/number";
import { cn } from "~/lib/utils";
import type { ValueHistoryRow } from "./holding-detail";
import {
  formatSnapshotMonth,
  getValueChange,
  isRecorded,
} from "./value-history";

export type ValuationInput = {
  isStock: boolean;
  currency: string;
};

export function ValuationInputAmount({
  row,
  input,
}: {
  row: ValueHistoryRow;
  input: ValuationInput;
}) {
  return input.isStock ? (
    <>
      <Number
        value={row.quantity}
        options={{ maximumFractionDigits: 8 }}
        sensitive
      />{" "}
      shares
    </>
  ) : (
    <Currency value={row.quantity} options={{ currency: input.currency }} />
  );
}

export function ValuationBreakdown({
  row,
  previous,
  input,
}: {
  row: ValueHistoryRow;
  previous?: ValueHistoryRow;
  input: ValuationInput;
}) {
  const change = previous && getValueChange(row, previous);
  const inputLabel = input.isStock ? "Shares" : "Balance";
  const hasStockPrice = row.stockPrice ?? previous?.stockPrice;
  const hasFxRate = row.fxRate ?? previous?.fxRate;

  return (
    <div className="grid gap-5 md:grid-cols-2 md:gap-8">
      <div>
        <h4 className="mb-2 text-sm font-medium">Valuation inputs</h4>
        <dl className="grid grid-cols-[1fr_auto] gap-x-3 gap-y-1.5 text-sm">
          <dt className="text-muted-foreground">
            {inputLabel}
            {isRecorded(row) ? " · recorded" : " · carried forward"}
          </dt>
          <dd className="text-right">
            <ValuationInputAmount row={row} input={input} />
          </dd>
          {row.stockPrice && (
            <>
              <dt className="text-muted-foreground">
                Stock price{row.stockPriceIsCarried && " · carried forward"}
              </dt>
              <dd className="text-right">
                <Currency
                  value={row.stockPrice}
                  options={{ currency: input.currency }}
                />
              </dd>
            </>
          )}
          {row.fxRate && (
            <>
              <dt className="text-muted-foreground">
                FX rate{row.fxRateIsCarried && " · carried forward"}
              </dt>
              <dd className="text-right">
                <Number
                  value={row.fxRate}
                  options={{ maximumFractionDigits: 6 }}
                  sensitive
                />
              </dd>
            </>
          )}
          <dt className="border-t pt-2 font-medium">Value</dt>
          <dd className="border-t pt-2 text-right font-medium">
            <Currency value={row.valueInTarget} />
          </dd>
        </dl>
      </div>
      {previous && change && (
        <div>
          <h4 className="mb-2 text-sm font-medium">
            Change since {formatSnapshotMonth(previous.timestamp)}
          </h4>
          <dl className="grid grid-cols-[1fr_auto] gap-x-3 gap-y-1.5 text-sm">
            <ChangeLine label={inputLabel} value={change.quantity} />
            {hasStockPrice && (
              <ChangeLine label="Stock price" value={change.stockPrice} />
            )}
            {hasFxRate && <ChangeLine label="FX rate" value={change.fxRate} />}
            <ChangeLine label="Total change" value={change.total} total />
          </dl>
        </div>
      )}
    </div>
  );
}

function ChangeLine({
  label,
  value,
  total,
}: {
  label: string;
  value: ValueHistoryRow["valueInTarget"];
  total?: boolean;
}) {
  return (
    <>
      <dt
        className={
          total ? "border-t pt-2 font-medium" : "text-muted-foreground"
        }
      >
        {label}
      </dt>
      <dd className={cn("text-right", total && "border-t pt-2 font-medium")}>
        <Currency
          value={value}
          options={{ signDisplay: "exceptZero" }}
          className={cn(
            value.gt(0) && "text-financial-positive",
            value.lt(0) && "text-financial-negative",
          )}
        />
      </dd>
    </>
  );
}
