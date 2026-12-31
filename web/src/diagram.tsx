import { useEffect, useId, useState } from "react";

/** A ```mermaid block. The library is big, so only a page with one loads it. */
export function Diagram({ code }: { code: string }) {
  const id = `diagram-${useId().replace(/\W/g, "")}`;
  const [svg, setSvg] = useState<string | null>(null);
  useEffect(() => {
    let current = true;
    void (async () => {
      try {
        const { default: mermaid } = await import("mermaid");
        // `strict`, its default: no HTML and no scripts from the text.
        mermaid.initialize({
          startOnLoad: false,
          securityLevel: "strict",
          suppressErrorRendering: true,
          theme: "neutral",
        });
        const drawn = await mermaid.render(id, code);
        if (current) setSvg(drawn.svg);
      } catch {
        // Mistyped: what was written, which is how its author finds it.
        if (current) setSvg(null);
      }
    })();
    return () => {
      current = false;
    };
  }, [id, code]);
  return svg ? (
    <div className="diagram" dangerouslySetInnerHTML={{ __html: svg }} />
  ) : (
    <pre>
      <code>{code}</code>
    </pre>
  );
}
