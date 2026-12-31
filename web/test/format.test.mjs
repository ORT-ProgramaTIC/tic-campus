import assert from "node:assert/strict";
import { test } from "node:test";
import { format } from "../src/articles/format.ts";

/** The text after it, with `|` around what is left selected. */
function apply(kind, marked) {
  const start = marked.indexOf("|");
  const end = marked.lastIndexOf("|") - 1;
  const text = marked.replaceAll("|", "");
  const edit = format(kind, text, start, end);
  const next = text.slice(0, edit.from) + edit.insert + text.slice(edit.to);
  return `${next.slice(0, edit.start)}|${next.slice(edit.start, edit.end)}|${next.slice(edit.end)}`;
}

test("bold and code go around the selection, which stays selected", () => {
  assert.equal(apply("bold", "un |JOIN| más"), "un **|JOIN|** más");
  assert.equal(apply("bold", "||"), "**||**");
  assert.equal(apply("code", "|SELECT|"), "`|SELECT|`");
  assert.equal(apply("italic", "|JOIN|"), "*|JOIN|*");
  assert.equal(apply("code", "|a\nb|"), "```\n|a\nb|\n```");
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
