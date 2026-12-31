/** The editor's buttons: what each one does to the text and the selection. */

export type Format =
  "bold" | "italic" | "list" | "numbers" | "link" | "code" | "box" | "diagram";

export interface Edit {
  /** The stretch it replaces, and with what. */
  from: number;
  to: number;
  insert: string;
  /** What is selected afterwards. */
  start: number;
  end: number;
}

export function format(
  kind: Format,
  text: string,
  start: number,
  end: number,
): Edit {
  const chosen = text.slice(start, end);
  const around = (before: string, after: string): Edit => ({
    from: start,
    to: end,
    insert: before + chosen + after,
    start: start + before.length,
    end: end + before.length,
  });

  /** The same on lines of its own, apart from what is around it. */
  const block = (before: string, after: string): Edit =>
    around(
      (start === 0 || text[start - 1] === "\n" ? "" : "\n\n") + before + "\n",
      (chosen.endsWith("\n") ? "" : "\n") +
        after +
        (end === text.length || text[end] === "\n" ? "" : "\n\n"),
    );

  if (kind === "bold") return around("**", "**");
  if (kind === "italic") return around("*", "*");
  if (kind === "box") return block(":::importante", ":::");
  if (kind === "diagram") return block("```mermaid", "```");
  if (kind === "code")
    return chosen.includes("\n") ? block("```", "```") : around("`", "`");
  if (kind === "link") {
    const url = "https://";
    const at = start + chosen.length + 3;
    return {
      from: start,
      to: end,
      insert: `[${chosen}](${url})`,
      // The text first if there is none, else the address.
      start: chosen ? at : start + 1,
      end: chosen ? at + url.length : start + 1,
    };
  }
  // Whole lines, from the start of the first one.
  const from = text.lastIndexOf("\n", start - 1) + 1;
  const insert = text
    .slice(from, end)
    .split("\n")
    .map((line, i) => (kind === "numbers" ? `${i + 1}. ` : "- ") + line)
    .join("\n");
  return {
    from,
    to: end,
    insert,
    start: from + insert.length,
    end: from + insert.length,
  };
}
