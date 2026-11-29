import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const read = (path: string): string => readFileSync(resolve(process.cwd(), path), "utf8");

const shellColorFiles = [
  "index.html",
  "public/manifest.webmanifest",
  "src/index.css",
  "src/router.tsx",
  "public/oauth-callback.html",
  "../desktop/src/index.css",
  "../../packages/ui/src/styles.css",
] as const;

describe("shell canvas color", () => {
  it("uses one literal paper color for the canvas, chrome, and OAuth page", () => {
    for (const path of shellColorFiles) {
      expect(read(path), path).toContain("#fcfbf8");
      expect(read(path), path).not.toContain("#fbfaf7");
      expect(read(path), path).not.toContain("#f3efe4");
    }
  });

  it("does not convert the paper token through oklch", () => {
    const styles = read("../../packages/ui/src/styles.css");
    expect(styles).not.toContain("oklch(0.99 0.005 90)");
    expect(styles).toContain("--background: #fcfbf8;");
  });

  it("lets Safari reserve the status bar instead of painting under its vibrancy", () => {
    expect(read("index.html")).not.toContain("viewport-fit=cover");
  });

  it("tints Safari's native top and bottom chrome with the canvas color", () => {
    const html = read("index.html");
    const css = read("src/index.css");

    expect(html).toContain('class="safari-tint safari-tint-top"');
    expect(html).toContain('class="safari-tint safari-tint-bottom"');
    expect(css).toContain(".safari-tint {");
    expect(css).toContain("position: fixed");
    expect(css).toContain("width: 100%");
    expect(css).toContain("height: 12px");
    expect(css).toContain("background-color: var(--background, #fcfbf8)");
    expect(css).toContain("top: -7px");
    expect(css).toContain("bottom: -8px");
    expect(css).not.toContain("backdrop-filter");
    expect(css).not.toContain("opacity: 0");
    expect(css).not.toContain("visibility: hidden");
  });
});
