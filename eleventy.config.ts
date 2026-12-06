import { readFileSync } from "node:fs";
import { build } from "esbuild";
import { renderApp } from "./src/shortcodes/app";
import { HtmlBasePlugin } from "@11ty/eleventy";
import { icon } from "./src/shortcodes/icon";
import { tableOfContents } from "./src/filters/tableOfContents";
import mdAnchor from "markdown-it-anchor";
import mdAttrs from "markdown-it-attrs";

type CollectionItem = { data: Record<string, unknown>; date: Date };

// Project-level site data (contact email, Turnstile key), exposed to templates as `site`
const SITE_DATA = "site-data.json";
const readSiteData = (): unknown => JSON.parse(readFileSync(SITE_DATA, "utf8"));

const byNewest = (a: CollectionItem, b: CollectionItem): number =>
  b.date.getTime() - a.date.getTime();

// Convert .ts scripts to .js
const bundleScripts = () =>
  build({
    entryPoints: ["src/scripts/nav.ts", "src/scripts/blog.ts", "src/scripts/comments.ts", "src/scripts/adminComments.ts"],
    bundle: true,
    minify: true,
    format: "esm",
    target: "es2020",
    outdir: "_site/assets/js",
  });

/** Inlines the @imported partials into one minified stylesheet. */
const bundleStyles = () =>
  build({
    entryPoints: ["public/styles/main.css"],
    bundle: true,
    minify: true,
    outdir: "_site/assets/css",
  });

export default function (eleventyConfig: any) {
  eleventyConfig.addPassthroughCopy({ "public/images": "images" });
  eleventyConfig.addPassthroughCopy({ "book/docs": "book" });
  // Images kept beside a page's Markdown (e.g. guides/dumb-phone/photo.jpg, used as ![…](photo.jpg)) are
  // copied next to that page's output, so relative paths keep working. Only referenced files are copied.
  eleventyConfig.addPassthroughCopy("content/**/*.{jpg,jpeg,png,gif,webp,avif,svg}", { mode: "html-relative" });

  eleventyConfig.addWatchTarget("src/scripts/");
  eleventyConfig.addWatchTarget("src/shared/");
  eleventyConfig.addWatchTarget("public/styles/");
  eleventyConfig.on("eleventy.before", () => Promise.all([bundleScripts(), bundleStyles()]));

  eleventyConfig.addCollection("guides", (api: any) =>
    // Also matches guides kept in their own folder with their images (guides/<slug>/<slug>.md)
    api.getFilteredByGlob("content/guides/**/*.md"),
  );
  eleventyConfig.addCollection("posts", (api: any) =>
    api.getFilteredByGlob("content/blog/*.md").sort(byNewest),
  );

  eleventyConfig.addShortcode("icon", icon);
  eleventyConfig.addPairedShortcode("appcard", function (this: any, description: string, id: string) {
    return renderApp(id, this.ctx.apps?.[id], description);
  });
  // A function, so --serve picks up edits to the file on rebuild
  eleventyConfig.addGlobalData("site", readSiteData);
  eleventyConfig.addWatchTarget(SITE_DATA);
  eleventyConfig.addGlobalData("year", new Date().getFullYear());
  // Request files with build time (cache busting)
  eleventyConfig.addGlobalData("buildTime", Date.now());
  
  eleventyConfig.addFilter("tableOfContents", tableOfContents);
  eleventyConfig.addFilter("readableDate", (date: Date) =>
    date.toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric", timeZone: "UTC" }),
  );

  // Markdown plugins: ids on headings (for the contents list), and {.class #id} attribute syntax
  eleventyConfig.amendLibrary("md", (mdLib: any) => mdLib.use(mdAnchor).use(mdAttrs));

  // Prefixes site-root URLs in HTML attributes when built with --pathprefix (e.g. for a GitHub Pages project site).
  eleventyConfig.addPlugin(HtmlBasePlugin);

  return {
    // includes is relative to the input folder. There is no global data folder: site data comes from site-data.json. package.json (prebuild) and the deploy workflow also name _site.
    dir: {
      input: "content",
      includes: "../src/_includes",
      output: "_site",
    },
    markdownTemplateEngine: "njk",
    htmlTemplateEngine: "njk",
  };
}
