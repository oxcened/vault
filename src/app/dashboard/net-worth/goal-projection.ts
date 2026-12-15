import { type Prisma } from "@prisma/client";

type Snapshot = { timestamp: Date; netValue: Prisma.Decimal };

function monthIndex(date: Date) {
  return date.getUTCFullYear() * 12 + date.getUTCMonth();
}

export function averageMonthlyGain(history: Snapshot[]) {
  const latest = history.at(-1);
  if (!latest) return null;

  const latestMonth = monthIndex(latest.timestamp);
  const recent = new Map(
    history
      .map((snapshot) => [monthIndex(snapshot.timestamp), snapshot] as const)
      .filter(([month]) => month >= latestMonth - 6),
  );
  const first = recent.entries().next().value;
  if (!first || recent.size < 3) return null;

  const [firstMonth, firstSnapshot] = first;
  return latest.netValue
    .minus(firstSnapshot.netValue)
    .div(latestMonth - firstMonth);
}

export function projectGoalDate(
  history: Snapshot[],
  target: Prisma.Decimal,
  now = new Date(),
  customMonthlyGain?: Prisma.Decimal | null,
) {
  const latest = history.at(-1);
  if (!latest || latest.netValue.gte(target)) return null;

  const latestMonth = monthIndex(latest.timestamp);
  const monthlyGain = customMonthlyGain ?? averageMonthlyGain(history);
  if (!monthlyGain?.gt(0)) return null;

  const monthsFromSnapshot = target
    .minus(latest.netValue)
    .div(monthlyGain)
    .ceil();
  const projectedMonth = monthsFromSnapshot.plus(latestMonth);
  const currentMonth = monthIndex(now);
  if (projectedMonth.lt(currentMonth) || projectedMonth.gt(9999 * 12 + 11)) {
    return null;
  }

  return {
    date: new Date(
      Date.UTC(
        latest.timestamp.getUTCFullYear(),
        latest.timestamp.getUTCMonth() + monthsFromSnapshot.toNumber(),
        1,
      ),
    ),
    monthsRemaining: projectedMonth.minus(currentMonth).toNumber(),
  };
}
