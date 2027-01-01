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

/** `Entrega: 7 may, 23:59`. */
export const dueLabel = (instant: string | null) =>
  instant ? `Entrega: ${formatDue(instant)}` : "Sin fecha de entrega";

/** `Fecha: 7 may, 09:20 a 10:40`: an exam takes the block it starts with. */
export function examLabel(instant: string | null): string {
  if (!instant) return "Sin fecha";
  const start = toLocal(instant).slice(11);
  const end = BLOCKS.includes(start) ? ` a ${blockTime(start, "end")}` : "";
  return `Fecha: ${formatDue(instant)}${end}`;
}

/** An instant as the form holds it; `toInstant`'s way back. */
export const toLocal = (instant: string | null) =>
  instant
    ? new Date(instant)
        .toLocaleString("sv-SE", { timeZone: ZONE })
        .slice(0, 16)
        .replace(" ", "T")
    : "";

/** Today's date there, as a date input takes it (`sv-SE` writes ISO). */
export const today = () =>
  new Date().toLocaleDateString("sv-SE", { timeZone: ZONE });

/** When each of the school's six blocks starts. The api's own copy, with the
 *  ends, is in `api/src/offerings/presentations.ts`. */
export const BLOCKS = ["07:45", "09:20", "10:55", "13:10", "14:40", "16:10"];
const BLOCK_MINUTES = 80;

export type Edge = "start" | "end";

/** A block's start, or its end 80 minutes later. */
export function blockTime(start: string, edge: Edge): string {
  if (edge === "start") return start;
  const [hours, minutes] = start.split(":").map(Number);
  const end = hours * 60 + minutes + BLOCK_MINUTES;
  return [Math.floor(end / 60), end % 60]
    .map((part) => String(part).padStart(2, "0"))
    .join(":");
}
