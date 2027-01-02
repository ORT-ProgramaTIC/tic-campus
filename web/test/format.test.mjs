import assert from "node:assert/strict";
import { test } from "node:test";
import { format } from "../src/articles/format.ts";

/** The text after it, with `|` around what is left selected. */
function apply(kind, marked, language) {
  const start = marked.indexOf("|");
  const end = marked.lastIndexOf("|") - 1;
  const text = marked.replaceAll("|", "");
  const edit = format(kind, text, start, end, language);
  const next = text.slice(0, edit.from) + edit.insert + text.slice(edit.to);
  return `${next.slice(0, edit.start)}|${next.slice(edit.start, edit.end)}|${next.slice(edit.end)}`;
}

test("bold and code go around the selection, which stays selected", () => {
  assert.equal(apply("bold", "un |JOIN| más"), "un **|JOIN|** más");
  assert.equal(apply("bold", "||"), "**||**");
  assert.equal(apply("code", "|SELECT|"), "`|SELECT|`");
  assert.equal(apply("italic", "|JOIN|"), "*|JOIN|*");
});

test("a code block has a language, which changes from inside it", () => {
  assert.equal(apply("code", "|a\nb|", ""), "```\n|a\nb|\n```");
  assert.equal(apply("code", "|<p>|", "html"), "```html\n|<p>|\n```");
  const two = (one, other) => `${one}\na\n\`\`\`\n${other}\n\`\`\``;
  assert.equal(
    apply("code", two("```", "x\n```js\nb|c|"), "css"),
    two("```", "x\n```css\nb|c|"),
  );
  assert.equal(apply("code", "|```\na\n```|", "sql"), "```sql|\na\n```|");
  // Between two blocks it is a new one.
  assert.equal(
    apply("code", "```\na\n```\n|b|\n```\nc\n```", "sql"),
    "```\na\n```\n```sql\n|b|\n```\n```\nc\n```",
  );
});

test("a link asks for what it lacks", () => {
  assert.equal(apply("link", "|docs|"), "[docs](|https://|)");
  assert.equal(apply("link", "||"), "[||](https://)");
});

test("a list takes whole lines", () => {
  assert.equal(apply("list", "uno\nd|os\ntr|es"), "uno\n- dos\n- tr||es");
  assert.equal(apply("list", "||"), "- ||");
  assert.equal(apply("numbers", "|a\nb|"), "1. a\n2. b||");
});

test("a box and a diagram get lines of their own", () => {
  assert.equal(apply("box", "|ojo|"), ":::importante\n|ojo|\n:::");
  assert.equal(
    apply("box", "antes |ojo| después"),
    "antes \n\n:::importante\n|ojo|\n:::\n\n después",
  );
  assert.equal(apply("diagram", "a\n||\nb"), "a\n```mermaid\n||\n```\nb");
});
