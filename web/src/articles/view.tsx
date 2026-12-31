import { Text } from "../markdown.tsx";

export const imageUrl = (id: string) => `/api/uploads/${id}`;

/** An article as it is read: its image beside the title, then the text. */
export function ArticleView({
  title,
  subtitle,
  imageId,
  body,
}: {
  title: string;
  subtitle: string;
  imageId: string | null;
  body: string;
}) {
  return (
    <article>
      <header className="flex flex-col gap-5 sm:flex-row sm:items-center">
        {imageId && (
          <img
            src={imageUrl(imageId)}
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
        </div>
      </header>
      <div className="mt-8">
        <Text under={1}>{body}</Text>
      </div>
    </article>
  );
}
