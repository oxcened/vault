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

  const groups = {
    "This week": [] as T[],
    "Next week": [] as T[],
    "Later this month": [] as T[],
    "Next month": [] as T[],
    Later: [] as T[],
  };

  for (const schedule of [...schedules].sort(
    (a, b) => +a.nextDate - +b.nextDate,
  )) {
    const date = schedule.nextDate;

    if (date < nextWeek) {
      groups["This week"].push(schedule);
    } else if (date < weekAfterNext) {
      groups["Next week"].push(schedule);
    } else if (date < nextMonth) {
      groups["Later this month"].push(schedule);
    } else if (date < monthAfterNext) {
      groups["Next month"].push(schedule);
    } else {
      groups.Later.push(schedule);
    }
  }

  return Object.entries(groups)
    .filter(([, schedules]) => schedules.length > 0)
    .map(([label, schedules]) => ({ label, schedules }));
}
