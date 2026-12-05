import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { safeTopPx } from "../src/safeArea";

const source = readFileSync(resolve(process.cwd(), "src/safeArea.ts"), "utf8");

describe("safe area top inset", () => {
  it("keeps a Dynamic Island inset instead of clamping it", () => {
    expect(safeTopPx(59)).toBe(59);
    expect(safeTopPx(47)).toBe(47);
    expect(safeTopPx(0)).toBe(0);
    expect(safeTopPx(-4)).toBe(0);
    expect(safeTopPx(Number.NaN)).toBe(0);
  });

  it("does not cap the measured inset", () => {
    expect(source).not.toContain("MAX_TOP_INSET");
    expect(source).not.toContain("Math.min");
    expect(source).toContain("safeTopPx");
    expect(source).toContain('setProperty("--shell-safe-top"');
  });
});
