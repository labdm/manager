import { describe, expect, it } from "vitest";
import { safeTopPx } from "../src/safeArea";

describe("safe area top inset", () => {
  it("keeps a Dynamic Island inset instead of clamping it", () => {
    expect(safeTopPx(59)).toBe(59);
    expect(safeTopPx(47)).toBe(47);
    expect(safeTopPx(0)).toBe(0);
    expect(safeTopPx(-4)).toBe(0);
    expect(safeTopPx(Number.NaN)).toBe(0);
  });

});
