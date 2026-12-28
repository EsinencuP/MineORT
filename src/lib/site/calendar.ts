// Calendar days as plain "YYYY-MM-DD" strings, so that no time zone can move them.
const DAY = 86_400_000;
const at = (day: string) => Date.parse(`${day}T00:00:00Z`);
const text = (ms: number) => new Date(ms).toISOString().slice(0, 10);

export const isDay = (v: unknown): v is string =>
  typeof v === "string" &&
  /^\d{4}-\d{2}-\d{2}$/.test(v) &&
  !Number.isNaN(at(v)) &&
  text(at(v)) === v;

export const shiftDays = (day: string, days: number) =>
  text(at(day) + days * DAY);

/** The first day of the month that is this many months away. */
export function shiftMonth(day: string, months: number) {
  const d = new Date(at(day));
  return text(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + months, 1));
}

/** Monday to Sunday of the week this day is in. */
export function weekOf(day: string) {
  const monday = shiftDays(day, -((new Date(at(day)).getUTCDay() + 6) % 7));
  return Array.from({ length: 7 }, (_, i) => shiftDays(monday, i));
}

/** Whole weeks that cover the month of this day. */
export function monthGrid(day: string) {
  const last = shiftDays(shiftMonth(day, 1), -1);
  const days: string[] = [];
  for (let week = weekOf(shiftMonth(day, 0)); week[0] <= last;) {
    days.push(...week);
    week = weekOf(shiftDays(week[0], 7));
  }
  return days;
}

/** The calendar day of a moment in a time zone. */
export const dayIn = (timeZone: string, moment: Date | string = new Date()) =>
  new Intl.DateTimeFormat("sv-SE", { timeZone }).format(new Date(moment));

const names = (options: Intl.DateTimeFormatOptions) => {
  const f = new Intl.DateTimeFormat("ru-RU", { ...options, timeZone: "UTC" });
  return (day: string) => f.format(new Date(at(day)));
};
/** "декабрь", and 31 декабря, 31 дек., чт, четверг of a calendar day. */
export const monthName = names({ month: "long" });
export const dayText = names({ day: "numeric", month: "long" });
export const shortDay = names({ day: "numeric", month: "short" });
export const weekdayShort = names({ weekday: "short" });
export const weekdayDate = names({
  weekday: "long",
  day: "numeric",
  month: "long",
});

export function monthTitle(day: string) {
  const name = monthName(day);
  return `${name[0].toUpperCase()}${name.slice(1)} ${day.slice(0, 4)}`;
}
/** "28 декабря — 3 января" */
export const weekTitle = (day: string) => {
  const days = weekOf(day);
  return `${dayText(days[0])} — ${dayText(days[6])}`;
};
