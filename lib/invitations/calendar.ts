export interface CalendarMonth {
  year: number;
  month: number;
  monthName: string;
  offsetFromMonday: number;
  dayCount: number;
}

export function shiftCalendarMonth(monthKey: string, delta: number): string {
  const [year, month] = monthKey.split("-").map(Number);
  const shifted = new Date(Date.UTC(year, month - 1 + delta, 1));
  return `${shifted.getUTCFullYear()}-${String(shifted.getUTCMonth() + 1).padStart(2, "0")}`;
}

export function getCalendarMonth(monthKey: string): CalendarMonth {
  const [year, month] = monthKey.split("-").map(Number);
  const firstDay = new Date(Date.UTC(year, month - 1, 1));
  return {
    year,
    month,
    monthName: new Intl.DateTimeFormat("ru-RU", { month: "long", timeZone: "UTC" }).format(firstDay),
    offsetFromMonday: (firstDay.getUTCDay() + 6) % 7,
    dayCount: new Date(Date.UTC(year, month, 0)).getUTCDate(),
  };
}

export function calendarDateKey(year: number, month: number, day: number): string {
  return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}
