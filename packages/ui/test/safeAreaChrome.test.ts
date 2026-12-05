import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const read = (path: string): string => readFileSync(resolve(process.cwd(), path), "utf8");

const rule = (css: string, selector: string): string =>
  css.match(new RegExp(`${selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\s*\\{[^}]*\\}`))?.[0] ?? "";

describe("safe area chrome", () => {
  const shellCss = read("src/shell.css");
  const downloadsCss = read("src/downloads.css");

  it("pads the shell with the real top and side insets and leaves the bottom bar alone", () => {
    const frame = rule(shellCss, ".shell-frame");
    expect(frame).toContain("padding-top: var(--shell-safe-top, env(safe-area-inset-top, 0px))");
    expect(frame).toContain("padding-right: env(safe-area-inset-right, 0px)");
    expect(frame).toContain("padding-left: env(safe-area-inset-left, 0px)");
    expect(frame).toContain("padding-bottom: var(--shell-keyboard, 0px)");
    expect(frame).not.toContain("safe-area-inset-bottom");
  });

  it("places full-height sheets inside the safe rectangle", () => {
    expect(shellCss).toContain(
      `[data-sheet-side="left"],\n[data-sheet-side="right"] {\n  top: var(--shell-safe-top, env(safe-area-inset-top, 0px));\n  bottom: env(safe-area-inset-bottom, 0px);\n  height: auto;\n}`,
    );
    expect(shellCss).toContain(`[data-sheet-side="left"] {\n  left: env(safe-area-inset-left, 0px);\n}`);
    expect(shellCss).toContain(`[data-sheet-side="right"] {\n  right: env(safe-area-inset-right, 0px);\n}`);
    expect(read("src/components/ui/sheet.tsx")).toContain('data-sheet-side={side ?? "right"}');
  });

  it("pads a bottom sheet clear of the home indicator without covering the notch", () => {
    const bottom = rule(shellCss, '[data-sheet-side="bottom"]');
    expect(bottom).toContain("max-height: calc(100dvh - var(--shell-safe-top, env(safe-area-inset-top, 0px)))");
    expect(bottom).toContain("padding-bottom: calc(1.5rem + env(safe-area-inset-bottom, 0px))");
    expect(bottom).toContain("padding-left: calc(1.5rem + env(safe-area-inset-left, 0px))");
    expect(bottom).toContain("padding-right: calc(1.5rem + env(safe-area-inset-right, 0px))");
  });

  it("keeps a portaled dialog inside the vertical safe area", () => {
    const dialog = rule(shellCss, "[data-dialog-content]");
    expect(dialog).toContain("var(--shell-safe-top, env(safe-area-inset-top, 0px))");
    expect(dialog).toContain("env(safe-area-inset-bottom, 0px)");
    expect(read("src/components/ui/dialog.tsx")).toContain('data-dialog-content=""');
  });

  it("insets the signed-out page and the download page", () => {
    const page = rule(shellCss, ".safe-page");
    expect(page).toContain("padding-top: calc(1.5rem + var(--shell-safe-top, env(safe-area-inset-top, 0px)))");
    expect(page).toContain("padding-bottom: calc(1.5rem + env(safe-area-inset-bottom, 0px))");
    expect(read("src/TasksPage.tsx")).toContain("safe-page");
    expect(downloadsCss).toContain("calc(3rem + var(--shell-safe-top, env(safe-area-inset-top, 0px)))");
    expect(downloadsCss).toContain("calc(4.5rem + env(safe-area-inset-bottom, 0px))");
    expect(downloadsCss).toContain("calc(2rem + var(--shell-safe-top, env(safe-area-inset-top, 0px)))");
    expect(downloadsCss).toContain("calc(3.5rem + env(safe-area-inset-bottom, 0px))");
    expect(downloadsCss).toContain("calc(1.5rem + env(safe-area-inset-left, 0px))");
    expect(downloadsCss).toContain("calc(1.15rem + env(safe-area-inset-left, 0px))");
    expect(downloadsCss).toContain("calc(1.5rem + env(safe-area-inset-right, 0px))");
    expect(downloadsCss).toContain("calc(1.15rem + env(safe-area-inset-right, 0px))");
  });
});
