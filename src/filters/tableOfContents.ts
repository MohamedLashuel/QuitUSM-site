import { JSDOM } from "jsdom";
import { escapeHtml } from "../utils/escapeHtml";

export type TocEntry = { id: string; text: string };

/** Fewer sections than this and a contents list isn't worth showing. */
export const MIN_TOC_ENTRIES = 2;

/** Lists the article's top-level sections: every <h2> with an id (markdown-it-anchor gives them one). */
export const tocEntries = (html: string): TocEntry[] =>
  Array.from(JSDOM.fragment(html).querySelectorAll("h2[id]"), (heading) => ({
    id: heading.id,
    text: heading.textContent?.trim() ?? "",
  }));

const renderEntry = ({ id, text }: TocEntry): string =>
  `<li><a class="toc__link" href="#${escapeHtml(id)}">${escapeHtml(text)}</a></li>`;

/** Renders the entries as a list, or "" when there are too few to be useful. */
export const renderToc = (entries: TocEntry[]): string =>
  entries.length < MIN_TOC_ENTRIES ? "" : `<ol class="toc__list" role="list">${entries.map(renderEntry).join("")}</ol>`;

/** Eleventy filter: rendered article HTML in, table-of-contents list out. */
export const tableOfContents = (html: string): string => renderToc(tocEntries(html));
