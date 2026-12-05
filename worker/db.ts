import type { Comment, CommentInput } from "../src/shared/comments";

type CommentRow = {
  id: number;
  created_at: number;
  article: string;
  author: string | null;
  content: string;
  approved: number;
  reply_to: number | null;
};

const COLUMNS = "id, created_at, article, author, content, approved, reply_to";

const toComment = (row: CommentRow): Comment => ({
  id: row.id,
  createdAt: row.created_at,
  article: row.article,
  author: row.author,
  content: row.content,
  approved: row.approved === 1,
  replyTo: row.reply_to,
});

const all = async (statement: D1PreparedStatement): Promise<Comment[]> =>
  (await statement.all<CommentRow>()).results.map(toComment);

/** All comments on an article, newest first. Pending ones only when includePending is set. */
export const listComments = (db: D1Database, article: string, includePending: boolean): Promise<Comment[]> =>
  all(
    db
      .prepare(`SELECT ${COLUMNS} FROM comments WHERE article = ?1 AND (approved = 1 OR ?2) ORDER BY id DESC`)
      .bind(article, includePending ? 1 : 0),
  );

/** Pending comments on every article, newest first, older than the `before` id when given. */
export const listPending = (db: D1Database, limit: number, before: number | null): Promise<Comment[]> =>
  all(
    db
      .prepare(`SELECT ${COLUMNS} FROM comments WHERE approved = 0 AND id < ?1 ORDER BY id DESC LIMIT ?2`)
      .bind(before ?? Number.MAX_SAFE_INTEGER, limit),
  );

export const getComment = async (db: D1Database, id: number): Promise<Comment | null> => {
  const row = await db.prepare(`SELECT ${COLUMNS} FROM comments WHERE id = ?1`).bind(id).first<CommentRow>();
  return row ? toComment(row) : null;
};

/** Inserts a pending comment and returns it. */
export const insertComment = async (db: D1Database, input: CommentInput, now: number): Promise<Comment> => {
  const row = await db
    .prepare(
      `INSERT INTO comments (created_at, article, author, content, reply_to) VALUES (?1, ?2, ?3, ?4, ?5) RETURNING ${COLUMNS}`,
    )
    .bind(now, input.article, input.author, input.content, input.replyTo)
    .first<CommentRow>();
  return toComment(row!);
};

/** Approves a comment. Returns false if it doesn't exist. */
export const approveComment = async (db: D1Database, id: number): Promise<boolean> => {
  const result = await db.prepare("UPDATE comments SET approved = 1 WHERE id = ?1").bind(id).run();
  return result.meta.changes > 0;
};

/** Deletes a comment and its replies. Returns false if it doesn't exist. */
export const deleteComment = async (db: D1Database, id: number): Promise<boolean> => {
  // Replies are deleted explicitly too, rather than relying only on the foreign key's ON DELETE CASCADE
  const result = await db.prepare("DELETE FROM comments WHERE id = ?1 OR reply_to = ?1").bind(id).run();
  return result.meta.changes > 0;
};
