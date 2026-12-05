-- Comments on articles. Replies are one level deep: reply_to points at a top-level comment.
CREATE TABLE comments (
  id INTEGER PRIMARY KEY AUTOINCREMENT, -- AUTOINCREMENT: ids never reused, so they always ascend with time
  created_at INTEGER NOT NULL,          -- Unix time in milliseconds
  article TEXT NOT NULL,                -- Normalized page path, e.g. /guides/tips/
  author TEXT,                          -- NULL means "Anonymous"
  content TEXT NOT NULL,                -- Raw Markdown, rendered by the page script
  approved INTEGER NOT NULL DEFAULT 0,  -- 0 = pending, 1 = approved
  reply_to INTEGER REFERENCES comments(id) ON DELETE CASCADE
);

-- Loading an article's comments, and checking a reply's parent
CREATE INDEX comments_article ON comments (article, reply_to, id);
-- The admin page's list of pending comments, newest first
CREATE INDEX comments_pending ON comments (approved, id);
