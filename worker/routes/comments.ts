import { Hono, type Context } from "hono";
import { normalizeArticle, validateCommentInput, type CommentInput } from "../../src/shared/comments";
import { articleAcceptsComments } from "../articles";
import { requireAdmin, sameOrigin } from "../auth";
import { approveComment, deleteComment, getComment, insertComment, listComments, listPending } from "../db";
import type { AppEnv, Env } from "../env";
import { notifyNewComment } from "../notify";
import { verifyTurnstile } from "../turnstile";

const PENDING_PAGE = { default: 50, max: 100 };

const fail = (c: Context<AppEnv>, status: 400 | 403 | 404 | 429, error: string) => c.json({ error }, status);

const readJson = (c: Context<AppEnv>): Promise<Record<string, unknown> | null> =>
  c.req.json().catch(() => null);

const clientIp = (c: Context<AppEnv>): string | null => c.req.header("CF-Connecting-IP") ?? null;

/** Parses a positive integer query parameter, or returns null. */
const positiveInt = (value: string | undefined): number | null => {
  const number = Number(value);
  return Number.isSafeInteger(number) && number > 0 ? number : null;
};

/** A reply must answer an approved, top-level comment on the same article. */
const isValidParent = async (env: Env, input: CommentInput): Promise<boolean> => {
  if (input.replyTo === null) return true;
  const parent = await getComment(env.DB, input.replyTo);
  return parent !== null && parent.approved && parent.replyTo === null && parent.article === input.article;
};

export const comments = new Hono<AppEnv>();

// An article's comments. Admins also get pending ones, so the response must never be shared by caches.
comments.get("/", async (c) => {
  const article = normalizeArticle(c.req.query("article"));
  if (!article) return fail(c, 400, "Invalid article.");
  const admin = c.get("admin");
  c.header("Cache-Control", "private, no-store");
  return c.json({ admin, comments: await listComments(c.env.DB, article, admin) });
});

// Submits a comment for approval
comments.post("/", sameOrigin, async (c) => {
  const body = await readJson(c);
  const validation = validateCommentInput(body);
  if (!validation.ok) return fail(c, 400, validation.error);
  const input = validation.value;

  const ip = clientIp(c);
  const { success: underLimit } = await c.env.COMMENT_LIMITER.limit({ key: ip ?? "unknown" });
  if (!underLimit) return fail(c, 429, "You're posting too quickly. Please wait a minute and try again.");

  const token = typeof body?.token === "string" ? body.token : "";
  if (!(await verifyTurnstile(c.env.TURNSTILE_SECRET, token, ip))) {
    return fail(c, 403, "Verification failed. Please try again.");
  }

  const origin = new URL(c.req.url).origin;
  if (!(await articleAcceptsComments(c.env, origin, input.article))) return fail(c, 404, "Article not found.");
  if (!(await isValidParent(c.env, input))) return fail(c, 404, "The comment you're replying to wasn't found.");

  const comment = await insertComment(c.env.DB, input, Date.now());
  c.executionCtx.waitUntil(notifyNewComment(c.env, comment, origin));
  return c.json({ comment }, 201);
});

// Pending comments on every article, for the admin page (`before` pages to older ones)
comments.get("/pending", requireAdmin, async (c) => {
  const limit = Math.min(positiveInt(c.req.query("limit")) ?? PENDING_PAGE.default, PENDING_PAGE.max);
  const before = positiveInt(c.req.query("before"));
  c.header("Cache-Control", "private, no-store");
  return c.json({ comments: await listPending(c.env.DB, limit, before) });
});

const ADMIN_ACTIONS = { approve: approveComment, delete: deleteComment } as const;

const isAdminAction = (action: unknown): action is keyof typeof ADMIN_ACTIONS =>
  typeof action === "string" && Object.hasOwn(ADMIN_ACTIONS, action);

// Approves or deletes a comment (deleting also deletes its replies)
comments.post("/admin", sameOrigin, requireAdmin, async (c) => {
  const body = await readJson(c);
  const id = body?.id;
  if (!isAdminAction(body?.action) || typeof id !== "number" || !Number.isSafeInteger(id)) {
    return fail(c, 400, "Invalid action.");
  }
  if (!(await ADMIN_ACTIONS[body.action](c.env.DB, id))) return fail(c, 404, "Comment not found.");
  return c.body(null, 204);
});
