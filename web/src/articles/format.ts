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

/** The opening line of the code block a position is in, between its marks. */
function fenceAt(text: string, at: number) {
  let open: { from: number; to: number } | null = null;
  let from = 0;
  for (const line of text.split("\n")) {
    const to = from + line.length;
    if (open && /^```\s*$/.test(line)) {
      if (at < from) return open;
      open = null;
    } else if (!open && line.startsWith("```")) {
      if (at < from) return null;
      open = { from, to };
    }
    from = to + 1;
  }
  return open;
}

export function format(
  kind: Format,
  text: string,
  start: number,
  end: number,
  /** Of a code block, by highlight.js's names; empty is none. Without it, the
   *  code goes in its line. */
  language?: string,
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
  if (kind === "code") {
    if (language === undefined) return around("`", "`");
    const fence = fenceAt(text, start);
    if (!fence) return block("```" + language, "```");
    // One there is changes its language, and the cursor stays.
    const insert = "```" + language;
    const moved = (at: number) =>
      Math.max(at, fence.to) + insert.length - (fence.to - fence.from);
    return { ...fence, insert, start: moved(start), end: moved(end) };
  }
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
