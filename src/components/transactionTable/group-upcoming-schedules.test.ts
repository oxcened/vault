import { describe, expect, it } from "vitest";
import { groupUpcomingSchedules } from "./group-upcoming-schedules";

function schedule(year: number, month: number, day: number) {
  return { nextDate: new Date(year, month - 1, day, 12) };
}

describe("groupUpcomingSchedules", () => {
  it("groups different days into relative periods in chronological order", () => {
    const today = new Date(2026, 11, 9);
    const first = schedule(2026, 12, 10);
    const second = schedule(2026, 12, 13);
    const nextWeek = schedule(2026, 12, 14);
    const laterThisMonth = schedule(2026, 12, 28);
    const nextMonth = schedule(2027, 1, 1);
    const later = schedule(2027, 2, 1);

    expect(
      groupUpcomingSchedules(
        [later, second, nextMonth, first, laterThisMonth, nextWeek],
        today,
      ),
    ).toEqual([
      { label: "This week", schedules: [first, second] },
      { label: "Next week", schedules: [nextWeek] },
      { label: "Later this month", schedules: [laterThisMonth] },
      { label: "Next month", schedules: [nextMonth] },
      { label: "Later", schedules: [later] },
    ]);
  });

  it("keeps a week together when it crosses a month and year boundary", () => {
    const today = new Date(2026, 11, 23);
    const december = schedule(2026, 12, 31);
    const january = schedule(2027, 1, 1);
    const followingMonday = schedule(2027, 1, 4);

    expect(
      groupUpcomingSchedules([december, january, followingMonday], today),
    ).toEqual([
      { label: "Next week", schedules: [december, january] },
      { label: "Next month", schedules: [followingMonday] },
    ]);
  });

  it("starts next week on Monday and omits empty periods", () => {
    const monday = schedule(2027, 1, 4);
    expect(
      groupUpcomingSchedules([monday], new Date(2027, 0, 3)),
    ).toEqual([{ label: "Next week", schedules: [monday] }]);
    expect(groupUpcomingSchedules([], new Date(2027, 0, 3))).toEqual([]);
  });
});
