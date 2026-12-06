import { existsSync, readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { PLATFORMS, appIconPath, renderApp, validateApp, type App, type AppData } from "../src/shortcodes/app";

const data: AppData = {
  name: "Blocker & Co",
  links: { firefox: "https://example.com/ff", ios: "https://example.com/ios" },
  price: "$5/month",
};
/** A fake disk holding only the icons for the apps "blocker" and "other". */
const iconFiles = new Set([`public/images/icons/apps/blocker.png`, `public/images/icons/apps/other.png`]);
const fileExists = (diskPath: string) => iconFiles.has(diskPath);
const app: App = { ...data, icon: "/images/icons/apps/blocker.png" };

/** Renders a card into the document and returns its root element. */
const render = (overrides: Partial<AppData> = {}, description = "Some **bold** text.") => {
  document.body.innerHTML = renderApp("blocker", { ...data, ...overrides }, description, fileExists);
  return document.querySelector<HTMLElement>(".app-card")!;
};

const find = (card: HTMLElement, element: string) => card.querySelector<HTMLElement>(`.app-card__${element}`);

describe("appIconPath", () => {
  it("returns the site URL of the PNG named after the app id", () => {
    expect(appIconPath("blocker", fileExists)).toBe("/images/icons/apps/blocker.png");
    expect(appIconPath("other", fileExists)).toBe("/images/icons/apps/other.png");
  });
  it("rejects a missing icon, naming the file it looked for", () => {
    expect(() => appIconPath("missing", fileExists)).toThrow(`"missing" needs an icon at public/images/icons/apps/missing.png`);
  });
});

describe("validateApp", () => {
  it("accepts a valid app and resolves its icon", () => {
    expect(validateApp("blocker", data, fileExists)).toEqual(app);
  });
  it("rejects an unknown app id", () => {
    expect(() => validateApp("missing", undefined, fileExists)).toThrow(/unknown app "missing"/);
  });
  it("rejects an app without a name or price", () => {
    expect(() => validateApp("blocker", { ...data, name: "" }, fileExists)).toThrow(/needs a name and a price/);
    expect(() => validateApp("blocker", { ...data, price: undefined }, fileExists)).toThrow(/needs a name and a price/);
  });
  it("rejects an app without an icon file", () => {
    expect(() => validateApp("blocker", data, () => false)).toThrow(/needs an icon/);
  });
  it("rejects an app without links", () => {
    expect(() => validateApp("blocker", { ...data, links: {} }, fileExists)).toThrow(/no download links/);
  });
  it("rejects unknown platforms, naming them", () => {
    const typo = { ...data, links: { firefx: "https://example.com" } } as Partial<AppData>;
    expect(() => validateApp("blocker", typo, fileExists)).toThrow(/unknown platform\(s\) firefx/);
  });
});

describe("renderApp", () => {
  it("has no blank lines, so Markdown keeps it as one HTML block", () => {
    expect(renderApp("blocker", data, "One.\n\nTwo.", fileExists)).not.toMatch(/\n\s*\n/);
  });

  it("renders a decorative icon", () => {
    const icon = find(render(), "icon") as HTMLImageElement;
    expect(icon.getAttribute("src")).toBe(app.icon);
    expect(icon.getAttribute("alt")).toBe("");
  });

  it("renders an anchored, escaped heading", () => {
    const name = find(render(), "name")!;
    expect(name.tagName).toBe("H3");
    expect(name.id).toBe("blocker");
    expect(name.textContent).toBe("Blocker & Co");
  });

  it("renders the description as Markdown", () => {
    const body = find(render({}, "One **two**.\n\nThree."), "body")!;
    expect(body.querySelectorAll("p")).toHaveLength(2);
    expect(body.querySelector("strong")!.textContent).toBe("two");
  });

  it("renders one link per platform, labelled by platform with app context for screen readers", () => {
    const links = [...find(render(), "links")!.querySelectorAll<HTMLAnchorElement>(".app-card__link")];
    expect(links.map((link) => link.href)).toEqual(["https://example.com/ff", "https://example.com/ios"]);
    expect(links.map((link) => link.textContent)).toEqual(["Get Blocker & Co for Firefox", "Get Blocker & Co for iOS"]);
  });

  it("gives each link its platform's decorative icon", () => {
    const icon = render().querySelector(".app-card__link-icon")!;
    expect(icon.getAttribute("aria-hidden")).toBe("true");
    const firefoxPath = readFileSync(`public/images/icons/platforms/firefox.svg`, "utf8").match(/ d="([^"]+)"/)![1];
    expect(icon.querySelector("path")!.getAttribute("d")).toBe(firefoxPath);
  });

  it("names the download list after the app", () => {
    expect(find(render(), "links")!.getAttribute("aria-label")).toBe("Downloads for Blocker & Co");
  });

  it("shows the price as a badge", () => {
    const price = find(render({ price: "<$5" }), "price")!;
    expect(price.textContent).toBe("<$5");
    expect(price.classList.contains("free")).toBe(false);
  });

  it("marks free apps so they can be highlighted", () => {
    expect(find(render({ price: "Free" }), "price")!.classList.contains("free")).toBe(true);
  });

  it("only uses classes that some stylesheet defines", () => {
    const css = readdirSync("public/styles", { recursive: true, encoding: "utf8" })
      .filter((file) => file.endsWith(".css"))
      .map((file) => readFileSync(`public/styles/${file}`, "utf8"))
      .join("\n");
    const isDefined = (name: string) => new RegExp(`\\.${name}(?![\\w-])`).test(css);
    render({ price: "Free" });
    const classes = new Set([...document.querySelectorAll("[class]")].flatMap((el) => [...el.classList]));
    expect([...classes].filter((name) => !isDefined(name))).toEqual([]);
  });
});

describe("PLATFORMS", () => {
  it("has an icon file for every platform", () => {
    const missing = Object.keys(PLATFORMS).filter((platform) => !existsSync(`public/images/icons/platforms/${platform}.svg`));
    expect(missing).toEqual([]);
  });
});

describe("blockers app data", () => {
  it("has a valid entry and an icon file for every app", () => {
    const { apps } = JSON.parse(readFileSync("content/guides/blockers/blockers.11tydata.json", "utf8")) as { apps: Record<string, AppData> };
    Object.entries(apps).forEach(([id, data]) => expect(() => validateApp(id, data)).not.toThrow());
  });
});
