import type { ComponentProps } from "react";
import Markdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";

/** `#` is the first heading under the page's own, and so on down. */
const headings = (under: number): Components =>
  Object.fromEntries(
    [1, 2, 3, 4, 5, 6].map((level) => {
      const Tag = `h${Math.min(level + under, 6)}` as "h2";
      return [
        `h${level}`,
        ({ node: _, ...props }: ComponentProps<"h2"> & { node?: unknown }) => (
          <Tag {...props} />
        ),
      ];
    }),
  );

const UNDER = { 1: headings(1), 2: headings(2) };

/**
 * A teacher's Markdown (F7), styled by `.markdown` in `app.css`. Raw HTML in
 * it stays text, which is react-markdown's default. `under` is the level of
 * the heading it sits below.
 */
export function Text({ children, under }: { children: string; under: 1 | 2 }) {
  return (
    <div className="markdown">
      <Markdown remarkPlugins={[remarkGfm]} components={UNDER[under]}>
        {children}
      </Markdown>
    </div>
  );
}
