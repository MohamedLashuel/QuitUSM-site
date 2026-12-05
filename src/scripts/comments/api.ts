import type { Comment } from "../../shared/comments";

const ENDPOINT = "/api/comments";

/** An error whose message can be shown to the user as is. */
export class CommentsError extends Error {}

export type CommentSubmission = { article: string; name: string; content: string; replyTo: number | null; token: string };
export type ModerationAction = "approve" | "delete";

const errorMessage = async (response: Response): Promise<string> => {
  const body = (await response.json().catch(() => ({}))) as { error?: string };
  return body.error ?? "Something went wrong. Please try again later.";
};

const request = async <T>(path: string, init: RequestInit = {}): Promise<T> => {
  let response: Response;
  try {
    response = await fetch(path, { ...init, headers: { "Content-Type": "application/json" } });
  } catch {
    throw new CommentsError("Couldn't reach the server. Check your connection and try again.");
  }
  if (!response.ok) throw new CommentsError(await errorMessage(response));
  return (response.status === 204 ? undefined : await response.json()) as T;
};

const postJson = <T>(path: string, body: unknown) => request<T>(path, { method: "POST", body: JSON.stringify(body) });

/** An article's comments (pending ones included for admins), and whether the viewer is an admin. */
export const fetchComments = (article: string) =>
  request<{ admin: boolean; comments: Comment[] }>(`${ENDPOINT}?article=${encodeURIComponent(article)}`);

export const postComment = async (submission: CommentSubmission): Promise<Comment> =>
  (await postJson<{ comment: Comment }>(ENDPOINT, submission)).comment;

export const moderate = (action: ModerationAction, id: number) => postJson<void>(`${ENDPOINT}/admin`, { action, id });

/** Pending comments across the site, newest first; `before` pages to older ones. */
export const fetchPending = async (before?: number): Promise<Comment[]> =>
  (await request<{ comments: Comment[] }>(`${ENDPOINT}/pending${before ? `?before=${before}` : ""}`)).comments;
