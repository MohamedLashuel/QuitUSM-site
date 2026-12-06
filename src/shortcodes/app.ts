import { existsSync } from "node:fs";
import markdownIt from "markdown-it";
import { escapeHtml } from "../utils/escapeHtml";
import { icon } from "./icon";

// App cards, used in the best social media blockers article

export const PLATFORMS = {
  chrome: "Chrome",
  firefox: "Firefox",
  edge: "Edge",
  safari: "Safari",
  ios: "iOS",
  android: "Android",
  windows: "Windows",
  macos: "macOS",
  linux: "Linux",
  web: "Website",
} as const;

export type Platform = keyof typeof PLATFORMS;

/** An app as written under "apps" in content/guides/blockers/blockers.11tydata.json. */
export type AppData = {
  name: string;
  links: Partial<Record<Platform, string>>;
  price: string;
};

/** A validated app, with its icon URL resolved. */
export type App = AppData & { icon: string };

const md = markdownIt({ html: true });

const isPlatform = (key: string): key is Platform => Object.hasOwn(PLATFORMS, key);

/** Checks whether a file exists on disk. Tests pass a fake one so they don't depend on real icon files. */
export type FileExists = (diskPath: string) => boolean;

/** App icons are PNGs named after the app id (e.g. "stayfree" → apps/stayfree.png). Returns the icon's site URL. */
export const appIconPath = (id: string, fileExists: FileExists = existsSync): string => {
  const url = `/images/icons/apps/${id}.png`;
  const diskPath = `public${url}`;
  if (!fileExists(diskPath)) throw new Error(`app shortcode: "${id}" needs an icon at ${diskPath}`);
  return url;
};

/** Throws at build time so a typo in the app data breaks the build instead of silently dropping content. */
export const validateApp = (id: string, app: Partial<AppData> | undefined, fileExists: FileExists = existsSync): App => {
  if (!app) throw new Error(`app shortcode: unknown app "${id}" (add it to content/guides/blockers/blockers.11tydata.json)`);
  if (!app.name || !app.price) throw new Error(`app shortcode: "${id}" needs a name and a price`);
  const links = Object.entries(app.links ?? {});
  if (links.length === 0) throw new Error(`app shortcode: "${id}" has no download links`);
  const unknown = links.map(([key]) => key).filter((key) => !isPlatform(key));
  if (unknown.length > 0) {
    throw new Error(`app shortcode: "${id}" has unknown platform(s) ${unknown.join(", ")}; use one of ${Object.keys(PLATFORMS).join(", ")}`);
  }
  return { ...(app as AppData), icon: appIconPath(id, fileExists) };
};

const platformIcon = (platform: Platform): string => icon(`platforms/${platform}`, "app-card__link-icon");

const renderLink = (appName: string) => ([platform, url]: [string, string]): string => {
  const label = PLATFORMS[platform as Platform];
  return `<li><a class="app-card__link" href="${escapeHtml(url)}">${platformIcon(platform as Platform)}<span class="visually-hidden">Get ${escapeHtml(appName)} for </span>${label}</a></li>`;
};

const renderPrice = (price: string): string => {
  const free_class: string = (price == "Free" ? " free" : "")
  return ` <span class="app-card__price${free_class}">${escapeHtml(price)}</span>`
}

/**
 * Renders one app card. Output has no blank lines or indentation so Markdown treats it as a single HTML block.
 * The description is Markdown, rendered here because Nunjucks runs before Markdown and would leave it raw.
 */
const renderValidatedApp = (id: string, app: App, description: string): string =>
  [
    `<div class="app-card">`,
    `<div class="app-card__leftcol">`,
    `<img class="app-card__icon" src="${escapeHtml(app.icon)}" alt="" width="64" height="64">`,
    `${renderPrice(app.price)}`,
    `</div>`,
    `<div class="app-card__body">`,
    `<h3 class="app-card__name" id="${escapeHtml(id)}">${escapeHtml(app.name)}</h3>`,
    md.render(description.trim()).trim(),
    `</div>`,
    `<ul class="app-card__links" aria-label="Downloads for ${escapeHtml(app.name)}">`,
    ...Object.entries(app.links).map(renderLink(app.name)),
    `</ul>`,
    `</div>`,
  ].join("");

/** Validates the app's data entry, then renders its card. */
export const renderApp = (
  id: string,
  app: Partial<AppData> | undefined,
  description: string,
  fileExists: FileExists = existsSync,
): string => renderValidatedApp(id, validateApp(id, app, fileExists), description);