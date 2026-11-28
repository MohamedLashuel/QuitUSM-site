import { describe, expect, it } from "vitest";
import { renderToc, tableOfContents, tocEntries } from "../src/filters/tableOfContents";

const article = `
  <p>Intro</p>
  <h2 id="first">First <em>section</em></h2>
  <h3 id="sub">A subsection</h3>
  <h2>No id</h2>
  <h2 id="second">Second &amp; last</h2>
`;

/** Renders the filter output into the document and returns its links. */
const renderLinks = (html: string) => {
  document.body.innerHTML = tableOfContents(html);
  return [...document.querySelectorAll<HTMLAnchorElement>(".toc__link")];
};

describe("tocEntries", () => {
  it("lists only <h2> headings with an id, in order, as plain text", () => {
    expect(tocEntries(article)).toEqual([
      { id: "first", text: "First section" },
      { id: "second", text: "Second & last" },
    ]);
  });

  it("returns nothing for an article without sections", () => {
    expect(tocEntries("<p>Just text</p>")).toEqual([]);
  });
});

describe("renderToc", () => {
  it("renders nothing when there are too few sections to be useful", () => {
    expect(renderToc([])).toBe("");
    expect(renderToc([{ id: "only", text: "Only" }])).toBe("");
  });

  it("escapes ids and text", () => {
    const html = renderToc([
      { id: 'a"b', text: "<script>" },
      { id: "c", text: "C" },
    ]);
    expect(html).not.toContain("<script>");
    expect(html).toContain('href="#a&#34;b"');
  });
});

describe("tableOfContents", () => {
  it("links each section to its heading", () => {
    const links = renderLinks(article);
    expect(links.map((link) => link.getAttribute("href"))).toEqual(["#first", "#second"]);
    expect(links.map((link) => link.textContent)).toEqual(["First section", "Second & last"]);
  });

  it("keeps list semantics even though the list is unstyled", () => {
    renderLinks(article);
    expect(document.querySelector("ol")!.getAttribute("role")).toBe("list");
  });
});
