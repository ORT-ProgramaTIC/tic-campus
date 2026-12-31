import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { test } from "node:test";
import remarkDirective from "remark-directive";
import { directives } from "../src/directives.ts";

// react-markdown's own, which this package does not list.
const from = createRequire(import.meta.resolve("react-markdown"));
const load = async (name) => (await import(from.resolve(name))).default;
const unified = (await import(from.resolve("unified"))).unified;
const remarkParse = await load("remark-parse");

/** The tree as nested `[type or tag, …children]`, texts as they are. */
const shape = (node) =>
  node.type === "text"
    ? node.value
    : [node.data?.hName ?? node.type, ...(node.children ?? []).map(shape)];
const read = (value) => {
  const processor = unified()
    .use(remarkParse)
    .use(remarkDirective)
    .use(directives);
  return shape(processor.runSync(processor.parse(value), { value })).slice(1);
};

test("a box has a title, its own or Importante", () => {
  assert.deepEqual(read(":::importante\nojo\n:::"), [
    ["aside", ["paragraph", "Importante"], ["paragraph", "ojo"]],
  ]);
  assert.deepEqual(read(":::importante[Antes de entregar]\nojo\n:::"), [
    ["aside", ["paragraph", "Antes de entregar"], ["paragraph", "ojo"]],
  ]);
});

test("whatever else looks like a directive stays the text it was", () => {
  const text = (value) =>
    read(value)
      .flat(Infinity)
      .filter((one) => one !== "paragraph")
      .join("");
  for (const typed of [
    "hoy:mañana y 10:30",
    "std::cout y a:hover",
    "::video[x]",
    ":::otro\nhola\n:::",
  ])
    assert.equal(text(typed), typed);
});
