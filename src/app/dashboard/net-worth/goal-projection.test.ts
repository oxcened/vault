import { Prisma } from "@prisma/client";
import { describe, expect, it } from "vitest";
import { projectGoalDate } from "./goal-projection";

const amount = (value: number) => new Prisma.Decimal(value);
const snapshot = (month: number, value: number) => ({
  timestamp: new Date(Date.UTC(2026, month - 1, 25)),
  netValue: amount(value),
});

describe("net worth goal projection", () => {
  const history = [
    snapshot(1, 100000),
    snapshot(2, 120000),
    snapshot(5, 140000),
  ];

  it("uses elapsed calendar months when snapshots are missing", () => {
    expect(
      projectGoalDate(history, amount(160001), new Date("2026-06-05Z")),
    ).toEqual({
      date: new Date("2026-08-01T00:00:00Z"),
      monthsRemaining: 2,
    });
  });

  it("uses the custom gain with only one snapshot and falls back when reset", () => {
    const now = new Date("2026-06-05Z");
    expect(
      projectGoalDate(history.slice(-1), amount(160000), now, amount(10000)),
    ).toEqual({
      date: new Date("2026-07-01T00:00:00Z"),
      monthsRemaining: 1,
    });
    expect(projectGoalDate(history, amount(160000), now, null)).toEqual(
      projectGoalDate(history, amount(160000), now),
    );
  });

  it("omits a projection for insufficient, declining, completed, or outdated goals", () => {
    const now = new Date("2026-06-05Z");
    expect(projectGoalDate(history.slice(1), amount(160000), now)).toBeNull();
    expect(
      projectGoalDate(
        [snapshot(1, 150000), ...history.slice(1)],
        amount(160000),
        now,
      ),
    ).toBeNull();
    expect(projectGoalDate(history, amount(140000), now)).toBeNull();
    expect(
      projectGoalDate(history, amount(160000), new Date("2026-08-01Z")),
    ).toBeNull();
  });
});
