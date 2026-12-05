// @vitest-environment node
import { readFileSync } from "node:fs";
import { exportJWK, generateKeyPair, SignJWT } from "jose";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { getPlatformProxy } from "wrangler";
import type { Comment } from "../../src/shared/comments";
import { app } from "../../worker/index";
import type { Env } from "../../worker/env";

const ORIGIN = "https://quitusm.test";
const TEAM = "test-team";
const AUD = "test-aud";
const PASSING_TOKEN = "turnstile-pass";

/** The built pages the fake ASSETS binding serves: one with comments, one with them turned off. */
const PAGES: Record<string, string> = {
  "/guides/tips/": '<main><section id="comments"></section></main>',
  "/guides/other/": '<main><section id="comments"></section></main>',
  "/guides/no-comments/": "<main></main>",
};

// A real (local, in-memory) D1 database, with the migrations applied
const proxy = await getPlatformProxy<{ DB: D1Database }>({ configPath: "wrangler.jsonc", persist: false });

const migrationStatements = (): string[] =>
  readFileSync("migrations/0001_comments.sql", "utf8")
    .replace(/--.*$/gm, "")
    .split(";")
    .map((statement) => statement.trim())
    .filter(Boolean);

// Cloudflare Access: a signing key whose public half the fake certs endpoint serves
const { privateKey, publicKey } = await generateKeyPair("RS256");
const jwks = { keys: [{ ...(await exportJWK(publicKey)), kid: "test-key", alg: "RS256" }] };

const accessJwt = (audience = AUD) =>
  new SignJWT({ email: "admin@example.com" })
    .setProtectedHeader({ alg: "RS256", kid: "test-key" })
    .setIssuer(`https://${TEAM}.cloudflareaccess.com`)
    .setAudience(audience)
    .setIssuedAt()
    .setExpirationTime("1h")
    .sign(privateKey);

/** Fakes the two outside services the Worker calls: Turnstile siteverify and the Access certs. */
const fakeFetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
  const url = String(input instanceof Request ? input.url : input);
  if (url.includes("/turnstile/v0/siteverify")) {
    const token = (init?.body as FormData).get("response");
    return Response.json({ success: token === PASSING_TOKEN });
  }
  if (url === `https://${TEAM}.cloudflareaccess.com/cdn-cgi/access/certs`) return Response.json(jwks);
  return new Response("Unexpected fetch", { status: 500 });
};

let underRateLimit = true;
const sentEmails: { from: string; to: string }[] = [];

const env = (): Env => ({
  DB: proxy.env.DB,
  ASSETS: {
    fetch: async (request: Request) => {
      const page = PAGES[new URL(request.url).pathname];
      return page ? new Response(page) : new Response("Not found", { status: 404 });
    },
  } as unknown as Fetcher,
  COMMENT_LIMITER: { limit: async () => ({ success: underRateLimit }) },
  NOTIFY: { send: async (message: { from: string; to: string }) => void sentEmails.push(message) } as unknown as SendEmail,
  ACCESS_TEAM: TEAM,
  ACCESS_AUD: AUD,
  TURNSTILE_SECRET: "secret",
  NOTIFY_FROM: "comments@quitusm.test",
  NOTIFY_TO: "owner@quitusm.test",
});

let backgroundWork: Promise<unknown>[] = [];
const executionContext = {
  waitUntil: (promise: Promise<unknown>) => void backgroundWork.push(promise),
  passThroughOnException: () => {},
  props: {},
} as unknown as ExecutionContext;

type RequestOptions = { body?: unknown; headers?: Record<string, string>; origin?: string; base?: string; envOverrides?: Partial<Env> };

const request = (method: string, path: string, options: RequestOptions = {}) =>
  app.request(
    `${options.base ?? ORIGIN}${path}`,
    {
      method,
      headers: { "Content-Type": "application/json", Origin: options.origin ?? ORIGIN, ...options.headers },
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
    },
    { ...env(), ...options.envOverrides },
    executionContext,
  );

const adminHeaders = async () => ({ Cookie: `CF_Authorization=${await accessJwt()}` });

const post = (body: Record<string, unknown>, options: RequestOptions = {}) =>
  request("POST", "/api/comments", {
    ...options,
    body: { article: "/guides/tips/", content: "Hello", token: PASSING_TOKEN, ...body },
  });

const postComment = async (body: Record<string, unknown> = {}): Promise<Comment> =>
  ((await (await post(body)).json()) as { comment: Comment }).comment;

const adminAction = async (action: string, id: number) =>
  request("POST", "/api/comments/admin", { body: { action, id }, headers: await adminHeaders() });

const getComments = async (article = "/guides/tips/", headers: Record<string, string> = {}) => {
  const response = await request("GET", `/api/comments?article=${encodeURIComponent(article)}`, { headers });
  return (await response.json()) as { admin: boolean; comments: Comment[] };
};

beforeAll(async () => {
  vi.stubGlobal("fetch", fakeFetch);
  for (const statement of migrationStatements()) await proxy.env.DB.prepare(statement).run();
});

afterAll(async () => {
  vi.unstubAllGlobals();
  await proxy.dispose();
});

beforeEach(async () => {
  await proxy.env.DB.prepare("DELETE FROM comments").run();
  underRateLimit = true;
  sentEmails.length = 0;
  backgroundWork = [];
});

describe("posting a comment", () => {
  it("stores it as pending, trimmed and normalized, and emails the owner", async () => {
    const response = await post({ article: "/guides/tips", name: "  Sam ", content: "  Nice  " });
    expect(response.status).toBe(201);
    const { comment } = (await response.json()) as { comment: Comment };
    expect(comment).toMatchObject({ article: "/guides/tips/", author: "Sam", content: "Nice", approved: false, replyTo: null });

    await Promise.all(backgroundWork);
    expect(sentEmails).toEqual([expect.objectContaining({ from: "comments@quitusm.test", to: "owner@quitusm.test" })]);
  });

  it("stores a blank name as null (Anonymous)", async () => {
    expect((await postComment({ name: "   " })).author).toBeNull();
  });

  it.each([
    ["a name over 50 characters", { name: "x".repeat(51) }],
    ["an empty comment", { content: "   " }],
    ["a comment over 3,000 characters", { content: "x".repeat(3001) }],
    ["an invalid article path", { article: "https://evil.test/" }],
    ["a parent traversal path", { article: "/guides/../admin/" }],
    ["a non-numeric reply id", { replyTo: "1" }],
  ])("rejects %s", async (_, body) => {
    expect((await post(body)).status).toBe(400);
  });

  it("rejects a body that isn't JSON", async () => {
    const response = await app.request(
      `${ORIGIN}/api/comments`,
      { method: "POST", headers: { Origin: ORIGIN }, body: "not json" },
      env(),
      executionContext,
    );
    expect(response.status).toBe(400);
  });

  it("rejects a failed or missing Turnstile token", async () => {
    expect((await post({ token: "bad" })).status).toBe(403);
    expect((await post({ token: undefined })).status).toBe(403);
  });

  it("rejects posts over the rate limit", async () => {
    underRateLimit = false;
    expect((await post({})).status).toBe(429);
  });

  it("rejects articles that don't exist or have comments turned off", async () => {
    expect((await post({ article: "/guides/missing/" })).status).toBe(404);
    expect((await post({ article: "/guides/no-comments/" })).status).toBe(404);
  });

  it("rejects posts from another origin (CSRF)", async () => {
    expect((await post({}, { origin: "https://evil.test" })).status).toBe(403);
  });
});

describe("replies", () => {
  it("are only accepted on approved, top-level comments on the same article", async () => {
    const parent = await postComment();
    expect((await post({ replyTo: parent.id })).status).toBe(404); // still pending

    await adminAction("approve", parent.id);
    const reply = await post({ replyTo: parent.id });
    expect(reply.status).toBe(201);

    const { comment } = (await reply.json()) as { comment: Comment };
    await adminAction("approve", comment.id);
    expect((await post({ replyTo: comment.id })).status).toBe(404); // a reply to a reply
    expect((await post({ replyTo: parent.id, article: "/guides/other/" })).status).toBe(404); // another article
    expect((await post({ replyTo: 999_999 })).status).toBe(404); // doesn't exist
  });
});

describe("reading comments", () => {
  it("shows the public only approved comments, newest first, and never caches", async () => {
    const first = await postComment({ content: "first" });
    const second = await postComment({ content: "second" });
    await postComment({ content: "pending" });
    await adminAction("approve", first.id);
    await adminAction("approve", second.id);

    const response = await request("GET", "/api/comments?article=/guides/tips/");
    expect(response.headers.get("Cache-Control")).toBe("private, no-store");
    const body = (await response.json()) as { admin: boolean; comments: Comment[] };
    expect(body.admin).toBe(false);
    expect(body.comments.map((comment) => comment.content)).toEqual(["second", "first"]);
  });

  it("shows an admin pending comments too", async () => {
    await postComment({ content: "pending" });
    const body = await getComments("/guides/tips/", await adminHeaders());
    expect(body.admin).toBe(true);
    expect(body.comments.map((comment) => comment.content)).toEqual(["pending"]);
  });

  it("accepts the Access header as well as the cookie", async () => {
    expect((await getComments("/guides/tips/", { "Cf-Access-Jwt-Assertion": await accessJwt() })).admin).toBe(true);
  });

  it("ignores tokens that are forged, for another application, or garbage", async () => {
    await postComment();
    const forged = await new SignJWT({})
      .setProtectedHeader({ alg: "HS256", kid: "test-key" })
      .setIssuer(`https://${TEAM}.cloudflareaccess.com`)
      .setAudience(AUD)
      .sign(new TextEncoder().encode("x".repeat(32)));

    for (const token of [forged, await accessJwt("other-app"), "garbage"]) {
      const body = await getComments("/guides/tips/", { Cookie: `CF_Authorization=${token}` });
      expect(body).toEqual({ admin: false, comments: [] });
    }
  });

  it("rejects an invalid article", async () => {
    expect((await request("GET", "/api/comments?article=nope")).status).toBe(400);
  });

  it("only honours DEV_ADMIN on localhost", async () => {
    const devAdmin = { envOverrides: { DEV_ADMIN: "true" } };
    const local = await request("GET", "/api/comments?article=/guides/tips/", { ...devAdmin, base: "http://localhost:8787" });
    const live = await request("GET", "/api/comments?article=/guides/tips/", devAdmin);
    expect(((await local.json()) as { admin: boolean }).admin).toBe(true);
    expect(((await live.json()) as { admin: boolean }).admin).toBe(false);
  });
});

describe("admin actions", () => {
  it("require admin authorization", async () => {
    const comment = await postComment();
    const response = await request("POST", "/api/comments/admin", { body: { action: "approve", id: comment.id } });
    expect(response.status).toBe(403);
  });

  it("reject requests from another origin even with a valid login (CSRF)", async () => {
    const comment = await postComment();
    const response = await request("POST", "/api/comments/admin", {
      body: { action: "delete", id: comment.id },
      headers: await adminHeaders(),
      origin: "https://evil.test",
    });
    expect(response.status).toBe(403);
  });

  it("approve a comment", async () => {
    const comment = await postComment();
    expect((await adminAction("approve", comment.id)).status).toBe(204);
    expect((await getComments()).comments).toHaveLength(1);
  });

  it("delete a comment along with its replies", async () => {
    const parent = await postComment();
    await adminAction("approve", parent.id);
    await postComment({ replyTo: parent.id });
    await postComment({ content: "unrelated" });

    expect((await adminAction("delete", parent.id)).status).toBe(204);
    const remaining = (await getComments("/guides/tips/", await adminHeaders())).comments;
    expect(remaining.map((comment) => comment.content)).toEqual(["unrelated"]);
  });

  it("return 404 for missing comments and 400 for unknown actions", async () => {
    expect((await adminAction("approve", 999_999)).status).toBe(404);
    expect((await adminAction("toString", 1)).status).toBe(400);
  });
});

describe("pending list", () => {
  it("requires admin authorization", async () => {
    expect((await request("GET", "/api/comments/pending")).status).toBe(403);
  });

  it("lists pending comments across articles, newest first, paged by id", async () => {
    const ids: number[] = [];
    for (const article of ["/guides/tips/", "/guides/other/", "/guides/tips/"]) ids.push((await postComment({ article })).id);
    await adminAction("approve", ids[0]);

    const headers = await adminHeaders();
    const page = async (query: string) =>
      ((await (await request("GET", `/api/comments/pending${query}`, { headers })).json()) as { comments: Comment[] }).comments.map(
        (comment) => comment.id,
      );

    expect(await page("")).toEqual([ids[2], ids[1]]);
    expect(await page("?limit=1")).toEqual([ids[2]]);
    expect(await page(`?limit=1&before=${ids[2]}`)).toEqual([ids[1]]);
  });
});
