import type { Comment } from "../../shared/comments";

export type Thread = { comment: Comment; replies: Comment[] };

// Ids ascend with time, so they order comments by age
const oldestFirst = (a: Comment, b: Comment): number => a.id - b.id;
const newestFirst = (a: Comment, b: Comment): number => b.id - a.id;

/** Groups a flat comment list into threads: newest threads first, each thread's replies oldest first
 *  so they read as a conversation. Replies whose parent isn't in the list (e.g. it was deleted meanwhile) are dropped. */
export const buildThreads = (comments: Comment[]): Thread[] => {
  const repliesTo = (id: number) => comments.filter((comment) => comment.replyTo === id).sort(oldestFirst);
  return comments
    .filter((comment) => comment.replyTo === null)
    .sort(newestFirst)
    .map((comment) => ({ comment, replies: repliesTo(comment.id) }));
};

/** Shows the first `count` items and hides the rest. Returns whether any are still hidden. */
export const showFirst = (items: HTMLElement[], count: number): boolean => {
  items.forEach((item, index) => (item.hidden = index >= count));
  return items.length > count;
};
