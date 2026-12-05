import MarkdownIt from "markdown-it";

/** Comment Markdown: no raw HTML (it's escaped), no images or headings, and none of the site's plugins.
 *  markdown-it's default link validation already drops javascript:, vbscript:, file: and most data: URLs. */
const markdown = new MarkdownIt({ html: false, linkify: true, breaks: true }).disable(["image", "heading", "lheading"]);

// Links in comments are user content: tell search engines not to follow them, and don't leak window.opener
markdown.renderer.rules.link_open = (tokens, index, options, _env, self) => {
  tokens[index].attrSet("rel", "nofollow ugc noopener");
  return self.renderToken(tokens, index, options);
};

/** Renders a comment's Markdown to HTML that is safe to insert into the page. */
export const renderMarkdown = (source: string): string => markdown.render(source);
