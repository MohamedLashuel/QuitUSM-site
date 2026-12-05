/** The /admin/comments/ page: a table of pending comments to approve or delete. */
import { displayName, type Comment } from "../shared/comments";
import { CommentsError, fetchPending, moderate, type ModerationAction } from "./comments/api";
import { element } from "./comments/dom";

const PAGE_SIZE = 50; // The API's default page

type Page = { rows: HTMLElement; more: HTMLButtonElement; status: HTMLElement };

const dateTime = new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeStyle: "short" });

const actionButton = (action: ModerationAction, label: string, id: number) =>
  element("button", { type: "button", "data-action": action, "data-id": String(id) }, [label]);

const row = (comment: Comment): HTMLElement =>
  element("tr", { "data-row": String(comment.id) }, [
    element("td", {}, [displayName(comment)]),
    element("td", {}, [comment.content]),
    element("td", {}, [element("a", { href: `${comment.article}#comment-${comment.replyTo ?? comment.id}` }, [comment.article])]),
    element("td", {}, [element("time", { datetime: new Date(comment.createdAt).toISOString() }, [dateTime.format(comment.createdAt)])]),
    element("td", {}, [actionButton("approve", "Approve", comment.id), " ", actionButton("delete", "Delete", comment.id)]),
  ]);

const errorText = (error: unknown): string =>
  error instanceof CommentsError ? `${error.message} If you aren't signed in, visit /admin/auth/.` : "Something went wrong.";

const lastId = (page: Page): number | undefined => Number(page.rows.lastElementChild?.getAttribute("data-row")) || undefined;

/** Appends the next page of pending comments (the first page when the table is empty). */
const loadMore = async (page: Page): Promise<void> => {
  try {
    const comments = await fetchPending(lastId(page));
    page.rows.append(...comments.map(row));
    page.more.hidden = comments.length < PAGE_SIZE;
    page.status.textContent = page.rows.children.length ? "" : "No pending comments.";
  } catch (error) {
    page.status.textContent = errorText(error);
  }
};

const act = async (page: Page, button: HTMLElement): Promise<void> => {
  const action = button.dataset.action as ModerationAction;
  if (action === "delete" && !window.confirm("Delete this comment and all its replies?")) return;
  try {
    await moderate(action, Number(button.dataset.id));
    button.closest("tr")!.remove();
    page.status.textContent = action === "approve" ? "Comment approved." : "Comment deleted.";
  } catch (error) {
    page.status.textContent = errorText(error);
  }
};

export const initAdminComments = async (root: ParentNode = document): Promise<void> => {
  const table = root.querySelector<HTMLTableElement>("[data-pending]");
  const more = root.querySelector<HTMLButtonElement>("[data-pending-more]");
  const status = root.querySelector<HTMLElement>("#admin-status");
  if (!table || !more || !status) return;
  const page: Page = { rows: table.tBodies[0], more, status };

  table.addEventListener("click", (event) => {
    const button = (event.target as HTMLElement).closest<HTMLElement>("[data-action]");
    if (button) void act(page, button);
  });
  more.addEventListener("click", () => void loadMore(page));
  await loadMore(page);
};

void initAdminComments();
