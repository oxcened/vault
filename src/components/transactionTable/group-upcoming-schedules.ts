type UpcomingSchedule = { nextDate: Date };

/** Groups future schedules by local calendar weeks (Monday–Sunday) and months. */
export function groupUpcomingSchedules<T extends UpcomingSchedule>(
  schedules: T[],
  today: Date,
) {
  const year = today.getFullYear();
  const month = today.getMonth();
  const day = today.getDate();
  const daysUntilNextMonday = 7 - ((today.getDay() + 6) % 7);
  const nextWeek = new Date(year, month, day + daysUntilNextMonday);
  const weekAfterNext = new Date(year, month, day + daysUntilNextMonday + 7);
  const nextMonth = new Date(year, month + 1, 1);
  const monthAfterNext = new Date(year, month + 2, 1);

  const groups = [
    { label: "This week", schedules: [] as T[] },
    { label: "Next week", schedules: [] as T[] },
    { label: "Later this month", schedules: [] as T[] },
    { label: "Next month", schedules: [] as T[] },
    { label: "Later", schedules: [] as T[] },
  ];

  for (const schedule of [...schedules].sort(
    (a, b) => +a.nextDate - +b.nextDate,
  )) {
    const date = schedule.nextDate;
    const label =
      date < nextWeek
        ? "This week"
        : date < weekAfterNext
          ? "Next week"
          : date < nextMonth
            ? "Later this month"
            : date < monthAfterNext
              ? "Next month"
              : "Later";
    groups.find((group) => group.label === label)?.schedules.push(schedule);
  }

  return groups.filter((group) => group.schedules.length > 0);
}
