import type { ClassSlot } from "../api/types.ts";

/** The week's rules (F61), as BurocraTIC's grid has them. */

export const DAYS = [
  { value: "monday", label: "Lunes" },
  { value: "tuesday", label: "Martes" },
  { value: "wednesday", label: "Miércoles" },
  { value: "thursday", label: "Jueves" },
  { value: "friday", label: "Viernes" },
] as const;
export type Day = (typeof DAYS)[number]["value"];
export type Half = "first" | "second";

const ZONE = "America/Argentina/Buenos_Aires";

/** Today there, or Monday on a weekend. */
export function schoolDay(now: Date): { day: Day; isToday: boolean } {
  const name = now
    .toLocaleDateString("en-US", { weekday: "long", timeZone: ZONE })
    .toLowerCase();
  const found = DAYS.find((one) => one.value === name);
  return { day: found?.value ?? "monday", isToday: !!found };
}

/** The half of the year going on: the school's informal line is July 25th. */
export const currentHalf = (now: Date): Half =>
  now.toLocaleDateString("sv-SE", { timeZone: ZONE }).slice(5) > "07-25"
    ? "second"
    : "first";

export const inHalf = (slots: ClassSlot[], half: Half) =>
  slots.filter((one) => one.termKind === "full" || one.termKind === half);

/** What the rest of the week is put on top of, so it goes under it in a block. */
const isBackdrop = (slot: ClassSlot) => slot.subjectName === "Proyecto";

export const at = (slots: ClassSlot[], day: Day, block: number) =>
  slots
    .filter((one) => one.day === day && one.block === block)
    .sort((a, b) => Number(isBackdrop(a)) - Number(isBackdrop(b)));

/** One course's week. In a block with several, what is only of this half wins
 *  over what is all year's, then the optional over the mandatory; Proyecto
 *  always stays. A person's own week drops nothing. */
export function ofCourse(slots: ClassSlot[], course: string): ClassSlot[] {
  const score = (one: ClassSlot) =>
    (one.termKind === "full" ? 0 : 2) + (one.kind === "optional" ? 1 : 0);
  const own = slots.filter((one) => one.courseNames.includes(course));
  return [
    ...Map.groupBy(own, (one) => `${one.day} ${one.block}`).values(),
  ].flatMap((cell) => {
    const best = Math.max(...cell.map(score));
    return cell.filter((one) => score(one) === best || isBackdrop(one));
  });
}

export const className = (slot: ClassSlot) =>
  [slot.subjectName, slot.offeringName].filter(Boolean).join(" ");

/** The room, and who else is there: a teacher's own class says which courses. */
export const classDetail = (slot: ClassSlot) =>
  [
    slot.classroom,
    slot.mine === "teacher"
      ? slot.courseNames.map((name) => name.slice(-2)).join("/")
      : slot.teachers.join(" / "),
  ]
    .filter(Boolean)
    .join(" · ");
