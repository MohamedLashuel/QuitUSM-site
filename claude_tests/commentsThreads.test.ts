import { describe, expect, it } from "vitest";
import type { Comment } from "../src/shared/comments";
import { buildThreads, showFirst } from "../src/scripts/comments/threads";

const comment = (id: number, replyTo: number | null = null): Comment => ({
  id,
  replyTo,
  createdAt: id,
  article: "/a/",
  author: null,
  content: `c${id}`,
  approved: true,
});

describe("buildThreads", () => {
  it("groups replies under their comment: threads newest first, replies oldest first", () => {
    const threads = buildThreads([comment(1), comment(2, 1), comment(3), comment(4, 1)]);
    expect(threads.map((thread) => [thread.comment.id, thread.replies.map((reply) => reply.id)])).toEqual([
      [3, []],
      [1, [2, 4]],
    ]);
  });

  it("drops replies whose parent is missing", () => {
    expect(buildThreads([comment(2, 1)])).toEqual([]);
  });
});

describe("showFirst", () => {
  it("hides items past the count and reports whether any are hidden", () => {
    const items = [1, 2, 3].map(() => document.createElement("li"));
    expect(showFirst(items, 2)).toBe(true);
    expect(items.map((item) => item.hidden)).toEqual([false, false, true]);
    expect(showFirst(items, 3)).toBe(false);
  });
});
