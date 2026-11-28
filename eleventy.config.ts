import { build } from "esbuild";
import { renderApp, validateApp } from "./src/shortcodes/app";
import { HtmlBasePlugin } from "@11ty/eleventy";
import { icon } from "./src/shortcodes/icon";
import { relative } from "node:path";
import {
  ASSETS_DIR, CONTENT_DIR, DATA_DIR, IMAGES_DIR, IMAGES_URL, INCLUDES_DIR, OUTPUT_DIR, PAGES_DIR, PATH_PREFIX,
} from "./src/paths";
import { readPages } from "./src/utils/readPages";
import { tableOfContents } from "./src/filters/tableOfContents";
import mdAnchor from "markdown-it-anchor"
import mdAttrs from "markdown-it-attrs"

type CollectionItem = { data: Record<string, unknown>; date: Date };

const byNewest = (a: CollectionItem, b: CollectionItem): number =>
  b.date.getTime() - a.date.getTime();

// Convert .ts scripts to .js
const bundleScripts = () =>
  build({
    entryPoints: ["src/scripts/nav.ts", "src/scripts/blog.ts"],
    bundle: true,
    minify: true,
    format: "esm",
    target: "es2020",
    outdir: `${ASSETS_DIR}/js`,
  });

/** Inlines the @imported partials into one minified stylesheet. Site-root URLs (e.g. images/...) are left as-is. */
const bundleStyles = () =>
  build({
    entryPoints: ["src/styles/main.css"],
    bundle: true,
    minify: true,
    external: [`${IMAGES_URL}/*`],
    outdir: `${ASSETS_DIR}/css`,
  });

export default function (eleventyConfig: any) {
  eleventyConfig.addPassthroughCopy({ [IMAGES_DIR]: IMAGES_URL });
  eleventyConfig.addPassthroughCopy({ "book/docs": "book" });

  eleventyConfig.addWatchTarget("src/scripts/");
  eleventyConfig.addWatchTarget("src/styles/");
  eleventyConfig.on("eleventy.before", () => Promise.all([bundleScripts(), bundleStyles()]));

  // Page templates live with the code, outside the content folder, so they're added here.
  // Changing one re-runs this config so the edit is picked up while serving.
  readPages(PAGES_DIR).forEach(({ path, content }) => eleventyConfig.addTemplate(path, content));
  eleventyConfig.addWatchTarget(PAGES_DIR, { resetConfig: true });

  eleventyConfig.addCollection("guides", (api: any) =>
    api.getFilteredByGlob(`${CONTENT_DIR}/guides/*.md`),
  );
  eleventyConfig.addCollection("posts", (api: any) =>
    api.getFilteredByGlob(`${CONTENT_DIR}/blog/*.md`).sort(byNewest),
  );

  eleventyConfig.addShortcode("icon", icon);
  eleventyConfig.addPairedShortcode("appcard", function (this: any, description: string, id: string) {
    return renderApp(id, this.ctx.apps?.[id], description);
  });
  eleventyConfig.addGlobalData("year", new Date().getFullYear());
  // Request files with build time (cache busting)
  eleventyConfig.addGlobalData("buildTime", Date.now());
  eleventyConfig.addFilter("tableOfContents", tableOfContents);
  eleventyConfig.addFilter("readableDate", (date: Date) =>
    date.toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric", timeZone: "UTC" }),
  );

  // Use two markdown-it libraries
  eleventyConfig.amendLibrary("md", (mdLib) => mdLib.use(mdAnchor).use(mdAttrs) );

  eleventyConfig.addPlugin(HtmlBasePlugin);

  return {
    // includes and data are given relative to the input folder, as Eleventy expects.
    dir: {
      input: CONTENT_DIR,
      includes: relative(CONTENT_DIR, INCLUDES_DIR),
      data: relative(CONTENT_DIR, DATA_DIR),
      output: OUTPUT_DIR,
    },
    markdownTemplateEngine: "njk",
    htmlTemplateEngine: "njk",
    pathPrefix: PATH_PREFIX,
  };
}
