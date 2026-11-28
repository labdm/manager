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
});
