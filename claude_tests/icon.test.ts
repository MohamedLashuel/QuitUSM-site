import { describe, expect, it } from "vitest";
import { icon } from "../src/shortcodes/icon";

const render = (name: string, className?: string): SVGSVGElement => {
  document.body.innerHTML = icon(name, className);
  return document.body.querySelector("svg")!;
};

describe("icon", () => {
  it("inlines the named SVG as a single element", () => {
    render("menu");
    expect(document.body.children).toHaveLength(1);
    expect(document.body.querySelector("svg path")).not.toBeNull();
  });

  it("hides the icon from assistive tech and keyboard focus", () => {
    const svg = render("menu");
    expect(svg.getAttribute("aria-hidden")).toBe("true");
    expect(svg.getAttribute("focusable")).toBe("false");
  });

  it("adds the icon class plus any extra class", () => {
    expect(render("menu").getAttribute("class")).toBe("icon");
    expect(render("menu", "footer__icon").getAttribute("class")).toBe("icon footer__icon");
  });

  it("has no URLs for a path prefix to break", () => {
    expect(icon("menu")).not.toMatch(/url\(|src=|href=/);
  });

  it("throws on a missing icon so a typo breaks the build", () => {
    expect(() => icon("does-not-exist")).toThrow();
  });
});
