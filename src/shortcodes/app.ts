import { readdirSync } from "node:fs";
import { parse } from "node:path";
import markdownIt from "markdown-it";
import { icon } from "./icon";

export const APP_ICON_DIR = "public/images/icons/apps";
const APP_ICON_URL = "/images/icons/apps";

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

/** An app as written in src/_data/apps.json. */
export type AppData = {
  name: string;
  links: Partial<Record<Platform, string>>;
  price: string;
};

/** A validated app, with its icon URL resolved. */
export type App = AppData & { icon: string };

const md = markdownIt({ html: true });

const escapeHtml = (text: string): string =>
  text.replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`);

const isPlatform = (key: string): key is Platform => Object.hasOwn(PLATFORMS, key);

/** Read on each call so icons added while `npm start` is running are picked up. */
const listAppIcons = (): string[] => readdirSync(APP_ICON_DIR);

/** Returns the URL of the one icon file named after the app id, or throws if there are none or several. */
export const findAppIcon = (id: string, files: string[]): string => {
  const matches = files.filter((file) => parse(file).name === id);
  if (matches.length !== 1) {
    throw new Error(`app shortcode: "${id}" needs exactly one icon named "${id}.*" in ${APP_ICON_DIR}, found ${matches.length}`);
  }
  return `${APP_ICON_URL}/${matches[0]}`;
};

/** Throws at build time so a typo in apps.json breaks the build instead of silently dropping content. */
export const validateApp = (id: string, app: Partial<AppData> | undefined, iconFiles: string[] = listAppIcons()): App => {
  if (!app) throw new Error(`app shortcode: unknown app "${id}" (add it to src/_data/apps.json)`);
  if (!app.name || !app.price) throw new Error(`app shortcode: "${id}" needs a name and a price`);
  const links = Object.entries(app.links ?? {});
  if (links.length === 0) throw new Error(`app shortcode: "${id}" has no download links`);
  const unknown = links.map(([key]) => key).filter((key) => !isPlatform(key));
  if (unknown.length > 0) {
    throw new Error(`app shortcode: "${id}" has unknown platform(s) ${unknown.join(", ")}; use one of ${Object.keys(PLATFORMS).join(", ")}`);
  }
  return { ...(app as AppData), icon: findAppIcon(id, iconFiles) };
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
export const renderApp = (id: string, app: App, description: string): string =>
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
