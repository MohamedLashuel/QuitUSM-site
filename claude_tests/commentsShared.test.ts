import { describe, expect, it } from "vitest";
import { contentError, nameError, normalizeArticle, validateCommentInput } from "../src/shared/comments";

describe("normalizeArticle", () => {
  it.each([
    ["/guides/tips/", "/guides/tips/"],
    ["/guides/tips", "/guides/tips/"],
    ["/guides/tips/?ref=x#comments", "/guides/tips/"],
  ])("normalizes %s", (input, expected) => {
    expect(normalizeArticle(input)).toBe(expected);
  });

  it.each(["guides/tips/", "//evil.test/", "https://evil.test/", "/a/../admin/", "/a/<script>/", `/${"a".repeat(200)}/`, 42, null])(
    "rejects %s",
    (input) => {
      expect(normalizeArticle(input)).toBeNull();
    },
  );
});

describe("field errors", () => {
  it("limits names to 50 characters after trimming", () => {
    expect(nameError(` ${"x".repeat(50)} `)).toBeNull();
    expect(nameError("x".repeat(51))).toMatch(/50/);
  });

  it("requires a comment of at most 3,000 characters after trimming", () => {
    expect(contentError("  \n ")).toMatch(/empty/);
    expect(contentError(` ${"x".repeat(3000)} `)).toBeNull();
    expect(contentError("x".repeat(3001))).toMatch(/3000/);
  });
});

describe("validateCommentInput", () => {
  const valid = { article: "/guides/tips", name: " Sam ", content: " Hi ", replyTo: 3 };

  it("normalizes a valid submission", () => {
    expect(validateCommentInput(valid)).toEqual({
      ok: true,
      value: { article: "/guides/tips/", author: "Sam", content: "Hi", replyTo: 3 },
    });
  });

  it("treats a missing or blank name as anonymous and a missing replyTo as top-level", () => {
    const result = validateCommentInput({ article: "/a/", content: "Hi", name: "  " });
    expect(result).toEqual({ ok: true, value: { article: "/a/", author: null, content: "Hi", replyTo: null } });
  });

  it.each([
    ["no body", null],
    ["a bad article", { ...valid, article: "nope" }],
    ["a non-string name", { ...valid, name: 5 }],
    ["missing content", { ...valid, content: undefined }],
    ["a fractional reply id", { ...valid, replyTo: 1.5 }],
    ["a negative reply id", { ...valid, replyTo: -1 }],
  ])("rejects %s", (_, body) => {
    expect(validateCommentInput(body).ok).toBe(false);
  });
});
