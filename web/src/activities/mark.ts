/** A mark as typed, comma or dot. Empty is null; not from 1 to 10 with up to
 *  two decimals, undefined. */
export function parseMark(typed: string): number | null | undefined {
  const text = typed.trim();
  if (text === "") return null;
  if (!/^\d{1,2}([.,]\d{1,2})?$/.test(text)) return undefined;
  const value = Number(text.replace(",", "."));
  return value >= 1 && value <= 10 ? value : undefined;
}

export const formatMark = (value: number | null) =>
  value === null ? "" : String(value).replace(".", ",");
