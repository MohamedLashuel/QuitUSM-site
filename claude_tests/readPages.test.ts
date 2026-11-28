import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { readPages } from "../src/utils/readPages";

/** Makes a throwaway folder holding the given files. */
const folderWith = (files: Record<string, string>): string => {
  const dir = mkdtempSync(join(tmpdir(), "pages-"));
  Object.entries(files).forEach(([path, content]) => {
    mkdirSync(join(dir, path, ".."), { recursive: true });
    writeFileSync(join(dir, path), content);
  });
  return dir;
};

describe("readPages", () => {
  it("reads every Nunjucks template, keyed by its path in the folder, nested ones included", () => {
    const dir = folderWith({ "index.njk": "home", "blog/index.njk": "blog", "notes.txt": "skip me" });
    expect(readPages(dir)).toEqual([
      { path: "blog/index.njk", content: "blog" },
      { path: "index.njk", content: "home" },
    ]);
  });
});
