import { displayName, type Comment } from "../../shared/comments";
import { element } from "./dom";
import { renderMarkdown } from "./markdown";
import type { Thread } from "./threads";

export const PAGE_SIZE = { threads: 10, replies: 5 } as const;

const dateFormat = new Intl.DateTimeFormat("en-US", { year: "numeric", month: "long", day: "numeric" });

/** A button that the section's click handler dispatches on by its data-action. */
export const actionButton = (action: string, label: string, attributes: Record<string, string> = {}) =>
  element("button", { type: "button", class: `comment__action comment__action--${action}`, "data-action": action, ...attributes }, [label]);

export const commentElementId = (id: number): string => `comment-${id}`;

const meta = (comment: Comment): HTMLElement =>
  element("p", { class: "comment__meta" }, [
    element("span", { class: "comment__author", id: `${commentElementId(comment.id)}-author` }, [displayName(comment)]),
    " · ",
    element("time", { datetime: new Date(comment.createdAt).toISOString() }, [dateFormat.format(comment.createdAt)]),
    ...(comment.approved ? [] : [" ", element("span", { class: "comment__badge" }, ["Pending approval"])]),
  ]);

const body = (comment: Comment): HTMLElement => {
  const container = element("div", { class: "comment__body" });
  container.innerHTML = renderMarkdown(comment.content); // The only HTML insertion: markdown-it escapes raw HTML
  return container;
};

const actions = (comment: Comment, admin: boolean): HTMLElement[] => {
  const canReply = comment.replyTo === null && comment.approved;
  return [
    ...(canReply ? [actionButton("reply", "Reply", { "aria-expanded": "false", "aria-controls": `${commentElementId(comment.id)}-reply` })] : []),
    ...(admin && !comment.approved ? [actionButton("approve", "Approve")] : []),
    ...(admin ? [actionButton("delete", "Delete")] : []),
  ];
};

/** One comment: author, date, Markdown body and its buttons. Focusable so "Load more" can move focus to it. */
export const renderComment = (comment: Comment, admin: boolean): HTMLElement => {
  const buttons = actions(comment, admin);
  return element(
    "article",
    {
      class: `comment${comment.approved ? "" : " comment--pending"}`,
      id: commentElementId(comment.id),
      "data-comment-id": String(comment.id),
      "aria-labelledby": `${commentElementId(comment.id)}-author`,
      tabindex: "-1",
    },
    [meta(comment), body(comment), ...(buttons.length ? [element("div", { class: "comment__actions" }, buttons)] : [])],
  );
};

/** A list that pages its items with a "more" button below it. */
export const pagedList = (className: string, items: HTMLElement[], moreAction: string, moreLabel: string): HTMLElement[] => [
  element("ol", { class: className, "data-paged": moreAction }, items),
  actionButton(moreAction, moreLabel, { class: "button button--secondary comment-list__more" }),
];

export const renderReply = (reply: Comment, admin: boolean): HTMLElement => element("li", {}, [renderComment(reply, admin)]);

export const renderThread = ({ comment, replies }: Thread, admin: boolean): HTMLElement =>
  element("li", { class: "comment-thread" }, [
    renderComment(comment, admin),
    element("div", { class: "comment-thread__reply-form", id: `${commentElementId(comment.id)}-reply`, hidden: true }),
    ...(replies.length
      ? pagedList("comment-replies", replies.map((reply) => renderReply(reply, admin)), "more-replies", "Show more replies")
      : []),
  ]);

/** All threads, or a message when there are none. */
export const renderThreads = (threads: Thread[], admin: boolean): HTMLElement[] =>
  threads.length
    ? pagedList("comment-list", threads.map((thread) => renderThread(thread, admin)), "more-comments", "Load more comments")
    : [element("p", { class: "comments__empty" }, ["No comments yet. Be the first!"])];
