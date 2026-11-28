import { ICONS_URL, withPathPrefix } from "../paths";

/**
 * Renders a decorative SVG icon from the icons folder, colored via CSS mask + currentColor.
 * The URL lives in an inline style, which HtmlBasePlugin doesn't rewrite, so the prefix is applied here.
 */
export const icon = (name: string, className = ""): string =>
  `<span class="${["icon", className].filter(Boolean).join(" ")}" style="--icon: url('${withPathPrefix(`${ICONS_URL}/${name}.svg`)}')" aria-hidden="true"></span>`;
