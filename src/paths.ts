/** Where files live on disk and where they're served on the site. Build code and tests import paths from here. */

/** URL prefix the site is served under on GitHub Pages (https://<user>.github.io/QuitUSM-site/). */
export const PATH_PREFIX = "/QuitUSM-site/";

/** Writing only (guides, blog posts). Eleventy builds pages from this folder; each file's URL follows its path in it. */
export const CONTENT_DIR = "content";

/** Page templates (home, blog index, 404...), registered from code and served at their path in this folder. */
export const PAGES_DIR = "src/pages";

/** Layouts and partials, and global data files. */
export const INCLUDES_DIR = "src/_includes";
export const DATA_DIR = "src/_data";

/** Build output folder. package.json (prebuild) and .github/workflows/build-deploy.yml also name it, as they can't import this. */
export const OUTPUT_DIR = "_site";

/** Bundled scripts and styles, written straight into the output by esbuild. */
export const ASSETS_DIR = `${OUTPUT_DIR}/assets`;

/** Static images, copied from IMAGES_DIR on disk to IMAGES_URL on the site. */
export const IMAGES_DIR = "public/images";
export const IMAGES_URL = "/images";

export const ICONS_DIR = `${IMAGES_DIR}/icons`;
export const ICONS_URL = `${IMAGES_URL}/icons`;

/**
 * Adds PATH_PREFIX to a site-root URL. Only needed where HtmlBasePlugin can't do it automatically,
 * e.g. URLs inside inline styles.
 */
export const withPathPrefix = (url: string): string => `${PATH_PREFIX}${url.replace(/^\//, "")}`;
