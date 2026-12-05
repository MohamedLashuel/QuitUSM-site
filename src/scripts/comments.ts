/** Comment section on article pages (see layouts/article.njk and PLAN.md). */
import type { Comment } from "../shared/comments";
import { CommentsError, fetchComments, moderate, type ModerationAction } from "./comments/api";
import { element } from "./comments/dom";
import { createCommentForm, formTextarea } from "./comments/form";
import { commentElementId, PAGE_SIZE, pagedList, renderComment, renderReply, renderThread, renderThreads } from "./comments/render";
import { buildThreads, showFirst } from "./comments/threads";

type Section = {
  root: HTMLElement;
  article: string;
  siteKey: string;
  list: HTMLElement; // Holds the rendered threads
  status: HTMLElement; // Announces loading errors and admin actions
  admin: boolean;
  comments: Map<number, Comment>;
};

const PAGE_BY_ACTION: Record<string, number> = { "more-comments": PAGE_SIZE.threads, "more-replies": PAGE_SIZE.replies };

const announce = (section: Section, message: string): void => {
  section.status.textContent = message;
};

const errorText = (error: unknown): string =>
  error instanceof CommentsError ? error.message : "Something went wrong. Please try again later.";

// Paging: each [data-paged] list is followed by its "more" button

const pagedItems = (list: HTMLElement): HTMLElement[] => Array.from(list.children) as HTMLElement[];

const moreButton = (list: HTMLElement): HTMLElement => list.nextElementSibling as HTMLElement;

/** Shows the first page of every list in the container. */
const applyPaging = (container: HTMLElement): void =>
  container.querySelectorAll<HTMLElement>("[data-paged]").forEach((list) => {
    moreButton(list).hidden = !showFirst(pagedItems(list), PAGE_BY_ACTION[list.dataset.paged!]);
  });

/** Reveals the next page of a list's hidden items and moves focus to the first of them.
 *  Only hidden items are touched, so comments added since the list was rendered stay visible. */
const showMore = (button: HTMLElement): void => {
  const list = button.previousElementSibling as HTMLElement;
  const hidden = pagedItems(list).filter((item) => item.hidden);
  const page = hidden.slice(0, PAGE_BY_ACTION[button.dataset.action!]);
  page.forEach((item) => (item.hidden = false));
  button.hidden = hidden.length === page.length;
  page[0]?.querySelector<HTMLElement>(".comment")?.focus();
};

// Loading

const render = (section: Section, comments: Comment[]): void => {
  section.comments = new Map(comments.map((comment) => [comment.id, comment]));
  section.list.replaceChildren(...renderThreads(buildThreads(comments), section.admin));
  applyPaging(section.list);
};

const load = async (section: Section): Promise<void> => {
  try {
    const { admin, comments } = await fetchComments(section.article);
    section.admin = admin;
    render(section, comments);
  } catch (error) {
    section.list.replaceChildren(element("p", { class: "comments__empty" }, ["Comments couldn't be loaded."]));
  }
};

// Posting. A new comment is pending, so only an admin (who sees pending comments) gets it added to the page.
// It's inserted in place rather than reloading the list, which would reset paging and close open reply forms.

/** Adds a new thread at the top (threads are newest first). */
const addThread = (section: Section, comment: Comment): void => {
  const list = section.list.querySelector<HTMLElement>(".comment-list");
  if (list) return list.prepend(renderThread({ comment, replies: [] }, section.admin));
  section.list.replaceChildren(...renderThreads([{ comment, replies: [] }], section.admin)); // replaces "No comments yet"
  applyPaging(section.list);
};

/** Adds a reply at the end of its thread (replies are oldest first), creating the reply list if needed. */
const addReply = (section: Section, reply: Comment): void => {
  const thread = section.root.ownerDocument.getElementById(commentElementId(reply.replyTo!))!.closest("li")!;
  if (!thread.querySelector(".comment-replies")) {
    const [list, more] = pagedList("comment-replies", [], "more-replies", "Show more replies");
    more.hidden = true;
    thread.append(list, more);
  }
  thread.querySelector(".comment-replies")!.append(renderReply(reply, section.admin));
};

const onPosted = (section: Section) => (comment: Comment) => {
  if (!section.admin) return;
  section.comments.set(comment.id, comment);
  if (comment.replyTo === null) addThread(section, comment);
  else addReply(section, comment);
};

const commentForm = (section: Section, id: string, replyTo: number | null, onCancel?: () => void) =>
  createCommentForm({ id, article: section.article, siteKey: section.siteKey, replyTo, onPosted: onPosted(section), onCancel });

// Buttons

const commentIdOf = (button: HTMLElement): number => Number(button.closest<HTMLElement>("[data-comment-id]")!.dataset.commentId);

/** Opens or closes the reply form under a comment, creating it the first time. */
const toggleReply = (section: Section, button: HTMLElement): void => {
  const container = section.root.ownerDocument.getElementById(button.getAttribute("aria-controls")!)!;
  const close = () => {
    container.hidden = true;
    button.setAttribute("aria-expanded", "false");
    button.focus();
  };
  if (!container.hidden) return close();
  if (!container.firstChild) container.append(commentForm(section, `${container.id}-form`, commentIdOf(button), close));
  container.hidden = false;
  button.setAttribute("aria-expanded", "true");
  formTextarea(container.querySelector("form")!).focus();
};

const approve = (section: Section, id: number): void => {
  const approved = { ...section.comments.get(id)!, approved: true };
  section.comments.set(id, approved);
  const updated = renderComment(approved, section.admin);
  section.root.ownerDocument.getElementById(commentElementId(id))!.replaceWith(updated);
  updated.focus();
  announce(section, "Comment approved.");
};

const remove = (section: Section, button: HTMLElement): void => {
  button.closest("li")!.remove(); // A thread's <li> holds its replies, so they go too
  section.root.querySelector<HTMLElement>("h2")?.focus();
  announce(section, "Comment deleted.");
};

const moderateComment = async (section: Section, action: ModerationAction, button: HTMLElement): Promise<void> => {
  const id = commentIdOf(button);
  if (action === "delete" && !window.confirm("Delete this comment and all its replies?")) return;
  button.toggleAttribute("disabled", true);
  try {
    await moderate(action, id);
    if (action === "approve") approve(section, id);
    else remove(section, button);
  } catch (error) {
    button.toggleAttribute("disabled", false);
    announce(section, errorText(error));
  }
};

const handleClick = (section: Section) => (event: Event) => {
  const button = (event.target as HTMLElement).closest<HTMLElement>("[data-action]");
  const action = button?.dataset.action;
  if (!button || !action) return;
  if (action === "reply") toggleReply(section, button);
  else if (action === "approve" || action === "delete") void moderateComment(section, action, button);
  else if (action in PAGE_BY_ACTION) showMore(button);
};

/** Builds the comment section inside #comments, whose data attributes name the article and Turnstile site key. */
export const initComments = async (root: ParentNode = document): Promise<void> => {
  const container = root.querySelector<HTMLElement>("#comments[data-article]");
  if (!container) return;
  const section: Section = {
    root: container,
    article: container.dataset.article!,
    siteKey: container.dataset.turnstileSiteKey ?? "",
    list: element("div", { class: "comments__list" }),
    status: element("p", { class: "visually-hidden", role: "status" }),
    admin: false,
    comments: new Map(),
  };
  container.append(commentForm(section, "comment-new", null), section.status, section.list);
  container.addEventListener("click", handleClick(section));
  await load(section);
};

void initComments();
