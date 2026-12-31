import type { ReactNode } from "react";
import { fileUrl, Text } from "../markdown.tsx";

/** An article as it is read: its image beside the title, then the text. */
export function ArticleView({
  title,
  subtitle,
  imageId,
  body,
  children,
  box,
}: {
  title: string;
  subtitle: string;
  imageId: string | null;
  body: string;
  /** Under the title. */
  children?: ReactNode;
  /** Between the header and the text. */
  box?: ReactNode;
}) {
  return (
    <article>
      <header className="flex flex-col gap-5 sm:flex-row sm:items-center">
        {imageId && (
          <img
            src={fileUrl(imageId)}
            alt=""
            className="aspect-square w-32 shrink-0 rounded-3xl object-cover"
          />
        )}
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold wrap-break-word sm:text-3xl">
            {title}
          </h1>
          {subtitle && (
            <p className="mt-1 wrap-break-word text-ink-muted">{subtitle}</p>
          )}
          {children && <div className="mt-3">{children}</div>}
        </div>
      </header>
      {box && <div className="mt-6 empty:hidden">{box}</div>}
      <div className="mt-8">
        <Text under={1}>{body}</Text>
      </div>
    </article>
  );
}
