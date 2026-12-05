/** Comment types and validation shared by the Worker (worker/) and the page script (src/scripts/comments/). */

export const LIMITS = { name: 50, content: 3000, articlePath: 200 } as const;

export type Comment = {
  id: number;
  createdAt: number; // Unix time in milliseconds
  article: string;
  author: string | null; // null means "Anonymous"
  content: string; // Raw Markdown
  approved: boolean;
  replyTo: number | null;
};

/** A validated, normalized comment submission. */
export type CommentInput = {
  article: string;
  author: string | null;
  content: string;
  replyTo: number | null;
};

export type Validation<T> = { ok: true; value: T } | { ok: false; error: string };

export const ANONYMOUS = "Anonymous";

export const displayName = (comment: Pick<Comment, "author">): string => comment.author ?? ANONYMOUS;

/** Returns an error message for the (trimmed) name field, or null if it is valid. */
export const nameError = (name: string): string | null =>
  name.trim().length > LIMITS.name ? `Name must be at most ${LIMITS.name} characters.` : null;

/** Returns an error message for the (trimmed) comment field, or null if it is valid. */
export const contentError = (content: string): string | null => {
  const length = content.trim().length;
  if (length === 0) return "Comment can't be empty.";
  if (length > LIMITS.content) return `Comment must be at most ${LIMITS.content} characters.`;
  return null;
};

/** Normalizes a page path to the form articles are stored under ("/guides/tips/"), or null if it isn't one. */
export const normalizeArticle = (path: unknown): string | null => {
  if (typeof path !== "string" || !path.startsWith("/") || path.startsWith("//")) return null;
  const pathname = path.split(/[?#]/)[0];
  if (pathname.length > LIMITS.articlePath || !/^[\w\-./]+$/.test(pathname)) return null;
  if (pathname.split("/").some((segment) => segment === "." || segment === "..")) return null;
  return pathname.endsWith("/") ? pathname : `${pathname}/`;
};

const isPositiveInteger = (value: unknown): value is number =>
  typeof value === "number" && Number.isSafeInteger(value) && value > 0;

/** Validates an untrusted comment submission body. */
export const validateCommentInput = (body: unknown): Validation<CommentInput> => {
  const { article, name, content, replyTo } = (body ?? {}) as Record<string, unknown>;
  const normalizedArticle = normalizeArticle(article);
  if (!normalizedArticle) return { ok: false, error: "Invalid article." };
  if (name != null && typeof name !== "string") return { ok: false, error: "Invalid name." };
  if (typeof content !== "string") return { ok: false, error: "Invalid comment." };
  if (replyTo != null && !isPositiveInteger(replyTo)) return { ok: false, error: "Invalid reply." };

  const error = nameError(name ?? "") ?? contentError(content);
  if (error) return { ok: false, error };

  return {
    ok: true,
    value: {
      article: normalizedArticle,
      author: name?.trim() || null,
      content: content.trim(),
      replyTo: replyTo ?? null,
    },
  };
};
