/** Dates as the form holds them: Buenos Aires wall time, `2027-05-07T23:59`,
 *  empty for none. Argentina has no daylight saving, so the offset is fixed. */
const ZONE = "America/Argentina/Buenos_Aires";

/** Null while there is no date, or its time is still being typed. */
export const toInstant = (local: string): string | null =>
  /T\d\d:\d\d$/.test(local) ? `${local}:00-03:00` : null;

const SHORT = new Intl.DateTimeFormat("es-AR", {
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
  timeZone: ZONE,
});

/** `7 may, 23:59`. */
export const formatDue = (instant: string | null) =>
  instant ? SHORT.format(new Date(instant)) : "Sin fecha";

/** Today's date there, as a date input takes it (`sv-SE` writes ISO). */
export const today = () =>
  new Date().toLocaleDateString("sv-SE", { timeZone: ZONE });
