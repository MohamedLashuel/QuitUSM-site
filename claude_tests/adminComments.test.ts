import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Comment } from "../src/shared/comments";
import { initAdminComments } from "../src/scripts/adminComments";

const comment = (id: number, overrides: Partial<Comment> = {}): Comment => ({
  id,
  createdAt: Date.UTC(2026, 0, 1),
  article: "/guides/tips/",
  author: null,
  content: `<b>Comment ${id}</b>`,
  approved: false,
  replyTo: null,
  ...overrides,
});

let pages: Record<string, Response>;
let posts: unknown[];

const fakeFetch = vi.fn(async (url: string, init: RequestInit = {}) => {
  if (init.method === "POST") {
    posts.push(JSON.parse(String(init.body)));
    return new Response(null, { status: 204 });
  }
  return pages[url] ?? Response.json({ error: "Unexpected" }, { status: 500 });
});

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

const setup = async () => {
  document.body.innerHTML = `
    <p id="admin-status" role="status"></p>
    <table data-pending><thead></thead><tbody></tbody></table>
    <button data-pending-more hidden>Load more</button>`;
  await initAdminComments(document);
};

const rows = () => Array.from(document.querySelectorAll("tbody tr"));
const status = () => document.querySelector("#admin-status")!.textContent;
const more = () => document.querySelector<HTMLButtonElement>("[data-pending-more]")!;

beforeEach(() => {
  vi.stubGlobal("fetch", fakeFetch);
  posts = [];
});

afterEach(() => vi.unstubAllGlobals());

describe("admin comments page", () => {
  it("lists pending comments as text, linking to the thread on the article", async () => {
    pages = { "/api/comments/pending": Response.json({ comments: [comment(2, { replyTo: 1 })] }) };
    await setup();
    const cells = Array.from(rows()[0].querySelectorAll("td"));
    expect(cells[0].textContent).toBe("Anonymous");
    expect(cells[1].textContent).toBe("<b>Comment 2</b>");
    expect(cells[1].querySelector("b")).toBeNull();
    expect(cells[2].querySelector("a")!.getAttribute("href")).toBe("/guides/tips/#comment-1");
    expect(more().hidden).toBe(true);
  });

  it("loads older comments after the last one", async () => {
    const firstPage = Array.from({ length: 50 }, (_, i) => comment(100 - i));
    pages = {
      "/api/comments/pending": Response.json({ comments: firstPage }),
      "/api/comments/pending?before=51": Response.json({ comments: [comment(10)] }),
    };
    await setup();
    expect(more().hidden).toBe(false);
    more().click();
    await flush();
    expect(rows()).toHaveLength(51);
    expect(more().hidden).toBe(true);
  });

  it("approves and deletes, removing the row", async () => {
    pages = { "/api/comments/pending": Response.json({ comments: [comment(1), comment(2)] }) };
    vi.spyOn(window, "confirm").mockReturnValue(true);
    await setup();

    document.querySelector<HTMLElement>('[data-action="approve"][data-id="1"]')!.click();
    await flush();
    document.querySelector<HTMLElement>('[data-action="delete"][data-id="2"]')!.click();
    await flush();

    expect(posts).toEqual([{ action: "approve", id: 1 }, { action: "delete", id: 2 }]);
    expect(rows()).toHaveLength(0);
    expect(status()).toBe("Comment deleted.");
  });

  it("points to the sign-in page when not authorized", async () => {
    pages = { "/api/comments/pending": Response.json({ error: "Not authorized." }, { status: 403 }) };
    await setup();
    expect(status()).toMatch(/Not authorized. .*\/admin\/auth\//);
  });

  it("says when nothing is pending", async () => {
    pages = { "/api/comments/pending": Response.json({ comments: [] }) };
    await setup();
    expect(status()).toBe("No pending comments.");
  });
});
