import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Comment } from "../src/shared/comments";
import { initComments } from "../src/scripts/comments";

const comment = (id: number, overrides: Partial<Comment> = {}): Comment => ({
  id,
  createdAt: Date.UTC(2026, 0, id),
  article: "/guides/tips/",
  author: `Person ${id}`,
  content: `Comment ${id}`,
  approved: true,
  replyTo: null,
  ...overrides,
});

// Fake API: GET returns `server`, POSTs are recorded and answered with `postResponse`
let server: { admin: boolean; comments: Comment[] };
let posts: { url: string; body: Record<string, unknown> }[];
let postResponse: Response | null;

const fakeFetch = vi.fn(async (url: string, init: RequestInit = {}) => {
  if (init.method === "POST") {
    posts.push({ url, body: JSON.parse(String(init.body)) });
    return postResponse ?? Response.json({ comment: comment(999, { approved: false }) }, { status: 201 });
  }
  return Response.json(server);
});

// Fake Turnstile: one widget per form, whose token tests can set
let token: string | undefined;
const turnstile = { render: vi.fn(() => "widget"), getResponse: vi.fn(() => token), reset: vi.fn() };

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

const setup = async (comments: Comment[], admin = false) => {
  server = { admin, comments };
  document.body.innerHTML = `<section id="comments" data-article="/guides/tips/" data-turnstile-site-key="site-key"><h2 tabindex="-1">Comments</h2></section>`;
  await initComments(document);
  await flush();
};

const $ = <T extends HTMLElement = HTMLElement>(selector: string) => document.querySelector<T>(selector)!;
const $$ = (selector: string) => Array.from(document.querySelectorAll<HTMLElement>(selector));
const visible = (selector: string) => $$(selector).filter((item) => !item.hidden);
const authors = (selector: string) => visible(selector).map((item) => item.querySelector(".comment__author")!.textContent);
const button = (comment: number, action: string) => $(`#comment-${comment} [data-action="${action}"]`);

const fill = (form: HTMLFormElement, fields: { name?: string; content?: string }) => {
  for (const [name, value] of Object.entries(fields)) {
    const control = form.querySelector<HTMLInputElement>(`[name="${name}"]`)!;
    control.value = value;
    control.dispatchEvent(new Event("input"));
  }
};

const submit = async (form: HTMLFormElement) => {
  form.dispatchEvent(new Event("submit", { cancelable: true }));
  await flush();
};

const newForm = () => $<HTMLFormElement>("#comments > form");

beforeEach(() => {
  vi.stubGlobal("fetch", fakeFetch);
  window.turnstile = turnstile;
  posts = [];
  postResponse = null;
  token = "token";
  vi.clearAllMocks();
});

afterEach(() => vi.unstubAllGlobals());

describe("showing comments", () => {
  it("shows the 10 newest threads and reveals 10 more at a time, focusing the first new one", async () => {
    await setup(Array.from({ length: 25 }, (_, i) => comment(i + 1)));
    expect(authors(".comment-list > li")).toHaveLength(10);
    expect(authors(".comment-list > li")[0]).toBe("Person 25");

    const more = $('[data-action="more-comments"]');
    more.click();
    expect(visible(".comment-list > li")).toHaveLength(20);
    expect(document.activeElement?.id).toBe("comment-15");
    more.click();
    expect(visible(".comment-list > li")).toHaveLength(25);
    expect(more.hidden).toBe(true);
  });

  it("shows 5 replies per comment with a button for more", async () => {
    const replies = Array.from({ length: 7 }, (_, i) => comment(i + 2, { replyTo: 1 }));
    await setup([comment(1), ...replies]);
    expect(authors(".comment-replies > li")).toEqual(["Person 2", "Person 3", "Person 4", "Person 5", "Person 6"]);

    $('[data-action="more-replies"]').click();
    expect(visible(".comment-replies > li")).toHaveLength(7);
    expect(document.activeElement?.id).toBe("comment-7"); // the first newer reply
    expect($('[data-action="more-replies"]').hidden).toBe(true);
  });

  it("shows the author (or Anonymous), date and rendered Markdown, without running HTML", async () => {
    await setup([comment(1, { author: null, content: "**hi** <img src=x onerror=alert(1)>" }), comment(2, { author: "<b>Sam</b>" })]);
    expect($("#comment-1 .comment__author").textContent).toBe("Anonymous");
    expect($("#comment-1 time").getAttribute("datetime")).toBe("2026-01-01T00:00:00.000Z");
    expect($("#comment-1 .comment__body strong").textContent).toBe("hi");
    expect(document.querySelector(".comment img, .comment b")).toBeNull();
    expect($("#comment-2 .comment__author").textContent).toBe("<b>Sam</b>");
  });

  it("says so when there are no comments, or they fail to load", async () => {
    await setup([]);
    expect($(".comments__empty").textContent).toMatch(/No comments yet/);

    fakeFetch.mockResolvedValueOnce(Response.json({ error: "Database down." }, { status: 500 }));
    await setup([]);
    expect($(".comments__empty").textContent).toBe("Comments couldn't be loaded.");
  });
});

describe("posting", () => {
  it("validates fields before sending, and focuses the first invalid one", async () => {
    await setup([]);
    fill(newForm(), { name: "x".repeat(51), content: "  " });
    await submit(newForm());

    expect(posts).toEqual([]);
    expect($("#comment-new-name").hasAttribute("aria-invalid")).toBe(true);
    expect($("#comment-new-name-error").textContent).toMatch(/50/);
    expect($("#comment-new-content-error").textContent).toMatch(/empty/);
    expect(document.activeElement?.id).toBe("comment-new-name");

    fill(newForm(), { name: "Sam" });
    expect($("#comment-new-name").hasAttribute("aria-invalid")).toBe(false); // clears as you fix it
  });

  it("counts characters and flags going over the limit", async () => {
    await setup([]);
    fill(newForm(), { content: "x".repeat(3001) });
    expect($(".comment-form__count").textContent).toBe("3001 / 3000");
    expect($(".comment-form__count").classList).toContain("comment-form__count--over");
  });

  it("asks for the spam check when there's no Turnstile token", async () => {
    token = undefined;
    await setup([]);
    fill(newForm(), { content: "Hello" });
    await submit(newForm());
    expect(posts).toEqual([]);
    expect($(".comment-form__status").textContent).toMatch(/spam check/);
  });

  it("sends the comment with the token, then confirms, clears the form and resets Turnstile", async () => {
    await setup([]);
    expect(turnstile.render).toHaveBeenCalledWith(expect.any(HTMLElement), { sitekey: "site-key" });
    fill(newForm(), { name: "Sam", content: "Hello" });
    await submit(newForm());

    expect(posts).toEqual([
      { url: "/api/comments", body: { article: "/guides/tips/", name: "Sam", content: "Hello", replyTo: null, token: "token" } },
    ]);
    expect($(".comment-form__status").textContent).toMatch(/will appear once it's approved/);
    expect($<HTMLTextAreaElement>("#comment-new-content").value).toBe("");
    expect(turnstile.reset).toHaveBeenCalledWith("widget");
  });

  it("shows the server's error message", async () => {
    await setup([]);
    postResponse = Response.json({ error: "You're posting too quickly." }, { status: 429 });
    fill(newForm(), { content: "Hello" });
    await submit(newForm());
    expect($(".comment-form__status").textContent).toBe("You're posting too quickly.");
  });
});

describe("replying", () => {
  it("opens a reply form under the comment, posts with its id, and Cancel closes it", async () => {
    await setup([comment(1)]);
    const reply = button(1, "reply");
    reply.click();
    await flush(); // Turnstile renders the reply form's widget

    const form = $<HTMLFormElement>("#comment-1-reply form");
    expect(reply.getAttribute("aria-expanded")).toBe("true");
    expect(document.activeElement).toBe(form.querySelector("textarea"));

    fill(form, { content: "Agreed" });
    await submit(form);
    expect(posts[0].body).toMatchObject({ content: "Agreed", replyTo: 1 });

    Array.from(form.querySelectorAll("button")).find((b) => b.textContent === "Cancel")!.click();
    expect($("#comment-1-reply").hidden).toBe(true);
    expect(document.activeElement).toBe(reply);
  });

  it("isn't offered on replies", async () => {
    await setup([comment(1), comment(2, { replyTo: 1 })]);
    expect(document.querySelector('#comment-2 [data-action="reply"]')).toBeNull();
  });
});

describe("admin view", () => {
  it("is hidden from the public", async () => {
    await setup([comment(1)]);
    expect(document.querySelector('[data-action="approve"], [data-action="delete"]')).toBeNull();
  });

  it("marks pending comments, which can't be replied to until approved", async () => {
    await setup([comment(1, { approved: false })], true);
    expect($("#comment-1 .comment__badge").textContent).toBe("Pending approval");
    expect(document.querySelector('#comment-1 [data-action="reply"]')).toBeNull();
  });

  it("approves a comment", async () => {
    await setup([comment(1, { approved: false })], true);
    button(1, "approve").click();
    await flush();

    expect(posts).toEqual([{ url: "/api/comments/admin", body: { action: "approve", id: 1 } }]);
    expect(document.querySelector("#comment-1 .comment__badge")).toBeNull();
    expect(button(1, "reply")).not.toBeNull();
    expect(document.activeElement?.id).toBe("comment-1");
  });

  it("deletes a comment with its replies after confirming", async () => {
    await setup([comment(1), comment(2, { replyTo: 1 }), comment(3)], true);
    const confirm = vi.spyOn(window, "confirm").mockReturnValueOnce(false).mockReturnValueOnce(true);

    button(1, "delete").click();
    await flush();
    expect(posts).toEqual([]);

    button(1, "delete").click();
    await flush();
    expect(posts).toEqual([{ url: "/api/comments/admin", body: { action: "delete", id: 1 } }]);
    expect($$(".comment").map((element) => element.id)).toEqual(["comment-3"]);
    expect(confirm).toHaveBeenCalledTimes(2);
  });

});

describe("an admin's new comments", () => {
  const posted = (overrides: Partial<Comment>) =>
    (postResponse = Response.json({ comment: comment(999, { approved: false, ...overrides }) }, { status: 201 }));
  const getRequests = () => fakeFetch.mock.calls.filter(([, init]) => init?.method !== "POST").length;

  const reply = async (parent: number) => {
    button(parent, "reply").click();
    await flush(); // Turnstile renders the reply form's widget
    const form = $<HTMLFormElement>(`#comment-${parent}-reply form`);
    fill(form, { content: "My reply" });
    await submit(form);
    return form;
  };

  it("add a reply in place: the thread stays open behind Load more, and so does the reply form", async () => {
    await setup(Array.from({ length: 12 }, (_, i) => comment(i + 1)), true);
    $('[data-action="more-comments"]').click(); // reveals thread 2, the 11th newest
    posted({ replyTo: 2 });
    const form = await reply(2);

    expect(getRequests()).toBe(1); // no reload
    expect($("#comment-2").closest("li")!.hidden).toBe(false);
    expect($("#comment-999").closest("li")!.hidden).toBe(false);
    expect($("#comment-999 .comment__badge").textContent).toBe("Pending approval");
    expect(form.isConnected).toBe(true);
    expect($("#comment-2-reply").hidden).toBe(false);
    expect(form.querySelector(".comment-form__status")!.textContent).toMatch(/approved/);
  });

  it("add a reply at the end of the thread, and Show more doesn't hide it again", async () => {
    await setup([comment(1), ...Array.from({ length: 7 }, (_, i) => comment(i + 2, { replyTo: 1 }))], true);
    posted({ replyTo: 1 });
    await reply(1);

    const visibleReplies = () => visible(".comment-replies > li").map((li) => li.querySelector(".comment")!.id);
    expect(visibleReplies()).toEqual(["comment-2", "comment-3", "comment-4", "comment-5", "comment-6", "comment-999"]);
    $('[data-action="more-replies"]').click();
    expect(visibleReplies()).toHaveLength(8); // all 7 existing replies, plus the new one
    expect(document.activeElement?.id).toBe("comment-7");
    expect($('[data-action="more-replies"]').hidden).toBe(true);
  });

  it("start a reply list on a comment without replies", async () => {
    await setup([comment(1)], true);
    posted({ replyTo: 1 });
    await reply(1);
    expect($("#comment-1").closest("li")!.querySelector(".comment-replies #comment-999")).not.toBeNull();
    expect($('[data-action="more-replies"]').hidden).toBe(true);
  });

  it("add a new comment as the first thread, keeping the rest of the page as it was", async () => {
    await setup(Array.from({ length: 12 }, (_, i) => comment(i + 1)), true);
    $('[data-action="more-comments"]').click();
    fill(newForm(), { content: "Hello" });
    await submit(newForm());

    expect(getRequests()).toBe(1);
    expect($$(".comment-list > li")[0].querySelector(".comment")!.id).toBe("comment-999");
    expect(visible(".comment-list > li")).toHaveLength(13);
  });

  it("replace the empty message with the first comment", async () => {
    await setup([], true);
    fill(newForm(), { content: "Hello" });
    await submit(newForm());
    expect(document.querySelector(".comments__empty")).toBeNull();
    expect($("#comment-999")).not.toBeNull();
    expect($('[data-action="more-comments"]').hidden).toBe(true);
  });

  it("aren't added for readers, who can't see pending comments", async () => {
    await setup([comment(1)]);
    fill(newForm(), { content: "Hello" });
    await submit(newForm());
    expect(document.querySelector("#comment-999")).toBeNull();
    expect(getRequests()).toBe(1);
  });
});
