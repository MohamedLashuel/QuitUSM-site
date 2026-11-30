import { readFileSync } from "node:fs";

const readIcon = (name: string): string => readFileSync(`public/images/icons/${name}.svg`, "utf8").trim();

/**
 * Inlines a decorative SVG icon from the icons folder. Sized and colored by the `.icon` class (1em square, currentColor).
 * Inlining means no URL for a path prefix to break, and no extra request per icon.
 */
export const icon = (name: string, className = ""): string =>
  readIcon(name).replace(
    /^<svg\b/,
    `<svg class="${["icon", className].filter(Boolean).join(" ")}" aria-hidden="true" focusable="false"`,
  );
