import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const read = (path: string): string => readFileSync(resolve(process.cwd(), path), "utf8");

const rule = (css: string, selector: string): string =>
  css.match(new RegExp(`${selector}\\s*\\{[^}]*\\}`))?.[0] ?? "";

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

  it("paints under the status bar while reserving the safe area for content", () => {
    expect(read("index.html")).toContain("viewport-fit=cover");
    expect(read("src/safeArea.ts")).toContain("env(safe-area-inset-top, 0px)");
  });

  it("tints Safari's native top and bottom chrome with the canvas color", () => {
    const html = read("index.html");
    const tint = rule(read("src/index.css"), "\\.safari-tint");

    expect(html).toContain('class="safari-tint safari-tint-top"');
    expect(html).toContain('class="safari-tint safari-tint-bottom"');
    expect(tint).toContain("position: fixed");
    expect(tint).toContain("width: 100%");
    expect(tint).toContain("height: 12px");
    expect(tint).toContain("background-color: var(--background, #fcfbf8)");
    expect(tint).not.toContain("backdrop-filter");
  });
});
