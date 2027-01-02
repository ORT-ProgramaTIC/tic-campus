import { Download } from "lucide-react";
import type { ComponentProps } from "react";
import Markdown, { type Components, type ExtraProps } from "react-markdown";
import rehypeHighlight from "rehype-highlight";
import remarkDirective from "remark-directive";
import remarkGfm from "remark-gfm";
import { Diagram } from "./diagram.tsx";
import { directives } from "./directives.ts";

/** A subject's file (F9). */
export const fileUrl = (id: string) => `/api/uploads/${id}`;

/** `#` is the first heading under the page's own, and so on down. */
const headings = (under: number): Components =>
  Object.fromEntries(
    [1, 2, 3, 4, 5, 6].map((level) => {
      const Tag = `h${Math.min(level + under, 6)}` as "h2";
      return [
        `h${level}`,
        ({ node: _, ...props }: ComponentProps<"h2"> & ExtraProps) => (
          <Tag {...props} />
        ),
      ];
    }),
  );

const COMMON: Components = {
  // A link to a file is a button that downloads it.
  a: ({ node: _, children, ...props }) =>
    props.href?.startsWith(fileUrl("")) ? (
      <a {...props} download className="download">
        <Download className="size-4 shrink-0" aria-hidden />
        {children}
      </a>
    ) : (
      <a {...props}>{children}</a>
    ),
  pre: ({ node, ...props }) => {
    const [code] = node?.children ?? [];
    if (
      code?.type === "element" &&
      String(code.properties.className) === "language-mermaid" &&
      code.children[0]?.type === "text"
    )
      return <Diagram code={code.children[0].value} />;
    return <pre {...props} />;
  },
};

const UNDER = {
  1: { ...COMMON, ...headings(1) },
  2: { ...COMMON, ...headings(2) },
};

/**
 * A teacher's Markdown (F7), styled by `.markdown` in `app.css`. Raw HTML in
 * it stays text, which is react-markdown's default. `under` is the level of
 * the heading it sits below.
 */
export function Text({ children, under }: { children: string; under: 1 | 2 }) {
  return (
    <div className="markdown">
      <Markdown
        remarkPlugins={[remarkGfm, remarkDirective, directives]}
        rehypePlugins={[[rehypeHighlight, { plainText: ["mermaid"] }]]}
        components={UNDER[under]}
      >
        {children}
      </Markdown>
    </div>
  );
}
