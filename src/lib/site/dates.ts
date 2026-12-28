// Dates in the community zone. A time of day goes through LocalTime: it depends on the reader.
export const COMMUNITY_TZ = "Europe/Chisinau";

const format = (options: Intl.DateTimeFormatOptions) => {
  const f = new Intl.DateTimeFormat("ru-RU", {
    ...options,
    timeZone: COMMUNITY_TZ,
  });
  return (iso: string | Date) => f.format(new Date(iso));
};

/** 24 декабря 2026 г. */
export const fullDate = format({
  day: "numeric",
  month: "long",
  year: "numeric",
});
/** 24 дек. */
export const shortDate = format({ day: "numeric", month: "short" });
