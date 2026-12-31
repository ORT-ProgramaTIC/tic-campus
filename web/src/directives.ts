/**
 * `:::importante[Título]` … `:::` is the one directive there is (F7). Anything
 * else that parses as one, down to the `:mañana` of `hoy:mañana`, goes back to
 * being the text that was typed.
 */

interface Node {
  type: string;
  name?: string;
  value?: string;
  children?: Node[];
  data?: Record<string, unknown>;
  position?: { start: { offset?: number }; end: { offset?: number } };
}

export function directives() {
  return (tree: Node, file: { value: unknown }) => {
    const source = String(file.value);
    const walk = (parent: Node) => {
      parent.children = parent.children?.map((node) => {
        if (node.type === "containerDirective" && node.name === "importante") {
          const [label] = node.children ?? [];
          const titled = !!label?.data?.directiveLabel;
          node.data = { hName: "aside" };
          node.children = [
            {
              type: "paragraph",
              data: { hProperties: { className: "box-title" } },
              children: titled
                ? label.children
                : [{ type: "text", value: "Importante" }],
            },
            ...(node.children ?? []).slice(titled ? 1 : 0),
          ];
        } else if (/Directive$/.test(node.type)) {
          const text: Node = {
            type: "text",
            value: source.slice(
              node.position?.start.offset,
              node.position?.end.offset,
            ),
          };
          return node.type === "textDirective"
            ? text
            : { type: "paragraph", children: [text] };
        }
        walk(node);
        return node;
      });
    };
    walk(tree);
  };
}
