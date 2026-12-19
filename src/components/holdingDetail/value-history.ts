import Decimal from "decimal.js";
import { formatDate } from "~/utils/date";
import type { ValueHistoryRow } from "./holding-detail";

export function isRecorded(row: ValueHistoryRow) {
  return !!row.quantityId && !row.quantityIsCarried;
}

export function formatSnapshotMonth(
  timestamp: Date,
  year: "numeric" | "2-digit" = "numeric",
) {
  return formatDate({
    date: timestamp,
    options: { month: "short", year, timeZone: "UTC" },
  });
}

export function getValueChange(
  row: ValueHistoryRow,
  previousRow: ValueHistoryRow,
) {
  const quantity = row.quantity
    .minus(previousRow.quantity)
    .mul(previousRow.stockPrice ?? new Decimal(1))
    .mul(previousRow.fxRate ?? new Decimal(1));
  const stockPrice = row.quantity
    .mul(
      (row.stockPrice ?? new Decimal(1)).minus(
        previousRow.stockPrice ?? new Decimal(1),
      ),
    )
    .mul(previousRow.fxRate ?? new Decimal(1));
  const fxRate = row.quantity
    .mul(row.stockPrice ?? new Decimal(1))
    .mul(
      (row.fxRate ?? new Decimal(1)).minus(
        previousRow.fxRate ?? new Decimal(1),
      ),
    );
  const total = row.valueInTarget.minus(previousRow.valueInTarget);

  return { quantity, stockPrice, fxRate, total };
}
