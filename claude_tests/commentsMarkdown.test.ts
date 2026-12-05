import { describe, expect, it } from "vitest";
import { renderMarkdown } from "../src/scripts/comments/markdown";

const render = (source: string): HTMLElement => {
  const container = document.createElement("div");
  container.innerHTML = renderMarkdown(source);
  return container;
};

describe("comment Markdown", () => {
  it("renders basic formatting", () => {
    expect(render("**bold** and *italic*").innerHTML.trim()).toBe("<p><strong>bold</strong> and <em>italic</em></p>");
  });

  it("escapes raw HTML instead of rendering it", () => {
    const html = render('<img src=x onerror="alert(1)"><script>alert(1)</script>');
    expect(html.querySelector("img, script")).toBeNull();
    expect(html.textContent).toContain("<script>");
  });

  it.each(["javascript:alert(1)", "JAVASCRIPT:alert(1)", "vbscript:msgbox(1)", "data:text/html,<script>alert(1)</script>"])(
    "doesn't create links to %s",
    (url) => {
      expect(render(`[click](${url})`).querySelector("a")).toBeNull();
    },
  );

  it("marks links nofollow ugc noopener, including bare URLs", () => {
    for (const source of ["[site](https://example.com)", "see https://example.com"]) {
      expect(render(source).querySelector("a")?.getAttribute("rel")).toBe("nofollow ugc noopener");
    }
  });

  it("doesn't render images or headings", () => {
    const html = render("![pixel](https://tracker.test/p.png)\n\n# Huge\n\nBig\n===");
    expect(html.querySelector("img, h1, h2, h3, h4, h5, h6")).toBeNull();
  });

  it("doesn't use the site's Markdown plugins (attribute syntax, heading anchors)", () => {
    expect(render("text {.evil #id}").querySelector(".evil, #id")).toBeNull();
  });

  it("keeps single line breaks", () => {
    expect(render("one\ntwo").querySelector("br")).not.toBeNull();
  });
});
