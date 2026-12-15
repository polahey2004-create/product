export const EVENT_TIME_ZONE = "Europe/Moscow";

type DateTimeParts = {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
};

const moscowPartsFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: EVENT_TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

function partsAt(timestamp: number): DateTimeParts {
  const parts = moscowPartsFormatter.formatToParts(new Date(timestamp));
  const get = (type: Intl.DateTimeFormatPartTypes) => Number(parts.find((part) => part.type === type)?.value);
  return { year: get("year"), month: get("month"), day: get("day"), hour: get("hour"), minute: get("minute") };
}

function formatInput(parts: DateTimeParts) {
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${String(parts.year).padStart(4, "0")}-${pad(parts.month)}-${pad(parts.day)}T${pad(parts.hour)}:${pad(parts.minute)}`;
}

export function moscowDateTimeInputFromInstant(value: string): string {
  const timestamp = Date.parse(value);
  return Number.isFinite(timestamp) ? formatInput(partsAt(timestamp)) : "";
}

export function instantFromMoscowDateTimeInput(value: string): string | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(value);
  if (!match) return null;

  const requested: DateTimeParts = {
    year: Number(match[1]), month: Number(match[2]), day: Number(match[3]),
    hour: Number(match[4]), minute: Number(match[5]),
  };
  const calendarCheck = new Date(Date.UTC(requested.year, requested.month - 1, requested.day));
  if (calendarCheck.getUTCFullYear() !== requested.year
    || calendarCheck.getUTCMonth() + 1 !== requested.month
    || calendarCheck.getUTCDate() !== requested.day
    || requested.hour > 23 || requested.minute > 59) return null;

  const requestedAsUtc = Date.UTC(requested.year, requested.month - 1, requested.day, requested.hour, requested.minute);
  let timestamp = requestedAsUtc;
  for (let attempt = 0; attempt < 4; attempt += 1) {
    const observed = partsAt(timestamp);
    const observedAsUtc = Date.UTC(observed.year, observed.month - 1, observed.day, observed.hour, observed.minute);
    const correction = requestedAsUtc - observedAsUtc;
    timestamp += correction;
    if (correction === 0) break;
  }

  if (formatInput(partsAt(timestamp)) !== value) return null;
  return new Date(timestamp).toISOString();
}

export function moscowDateLabelFromInput(value: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);
  if (!match) return "Указать дату";
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]), 12));
  return new Intl.DateTimeFormat("ru-RU", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  }).format(date).replace(".", "");
}

export function moscowTodayInput(now = new Date()): string {
  return moscowDateTimeInputFromInstant(now.toISOString()).slice(0, 10);
}

export function formatMoscowEventDateTime(value: string): string {
  return new Intl.DateTimeFormat("ru-RU", {
    weekday: "long",
    day: "numeric",
    month: "long",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: EVENT_TIME_ZONE,
  }).format(new Date(value));
}

export function formatMoscowCompactEventDate(value: string): string {
  return new Intl.DateTimeFormat("ru-RU", {
    weekday: "short",
    day: "2-digit",
    month: "short",
    timeZone: EVENT_TIME_ZONE,
  }).format(new Date(value)).replaceAll(".", "").toLocaleUpperCase("ru-RU");
}
