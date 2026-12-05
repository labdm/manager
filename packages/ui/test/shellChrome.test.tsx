import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Tabs, TabsList, TabsTrigger } from "../src/components/ui/tabs";

const read = (path: string): string => readFileSync(resolve(process.cwd(), path), "utf8");
const shellCss = read("src/shell.css");
const shellSource = read("src/Shell.tsx");
const shellTypesSource = read("src/shellTypes.ts");
const appMenuSource = read("src/AppMenu.tsx");
const buttonSource = read("src/components/ui/button.tsx");

const rule = (css: string, selector: string): string =>
  css.match(new RegExp(`${selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\s*\\{[^}]*\\}`))?.[0] ?? "";

describe("shell chrome", () => {
  it("restores the original pill panel for the date chips", () => {
    const { container } = render(
      <Tabs defaultValue="daily">
        <TabsList>
          <TabsTrigger value="daily">Daily</TabsTrigger>
        </TabsList>
      </Tabs>,
    );
    const list = container.querySelector('[role="tablist"]');
    const trigger = container.querySelector('[role="tab"]');

    expect(list?.className).toContain("rounded-lg");
    expect(list?.className).toContain("bg-muted");
    expect(list?.className.split(/\s+/)).toContain("p-1");
    expect(trigger?.className).toContain("rounded-md");
    expect(trigger?.className).toContain("data-[state=active]:bg-background");
    expect(trigger?.className).toContain("data-[state=active]:shadow-sm");
    expect(trigger?.className).not.toContain("data-[state=active]:underline");
  });

  it("restores the original top navigation chrome", () => {
    expect(shellSource).toContain('variant="outline"\n                      size="sm"\n                      aria-label="Group switcher"');
    expect(appMenuSource).toContain('variant="outline"');
    expect(shellSource).toContain('<Badge variant="secondary">{count}</Badge>');
  });

  it("moves the reset countdown out of the chip row and into the section meter", () => {
    expect(shellSource).not.toContain("CHIP_HINTS");
    expect(shellTypesSource).not.toContain("Repeats every week");
    expect(shellSource).toContain("resetText={resetCountdown(chip, clock, resetMinute)}");
  });

  it("floats a raised, frosted nav over the list instead of reserving a layout block", () => {
    const shellMainRule = rule(shellCss, ".shell-main");
    const navRule = rule(shellCss, ".shell-main > .destination-bar");
    const panelRule = rule(shellCss, ".destination-panel");
    const clearanceRule = rule(shellCss, ".nav-clearance");

    expect(shellMainRule).toContain("position: relative");
    expect(navRule).toContain("position: absolute");
    expect(navRule).toContain("bottom: calc(1rem + env(safe-area-inset-bottom, 0px))");
    expect(navRule).toContain("z-index: 30");
    expect(navRule).toContain("background: transparent");
    expect(navRule).not.toContain("border-top");
    expect(navRule).toContain("box-shadow: none");
    expect(navRule).toContain("pointer-events: none");

    expect(panelRule).toContain("padding: 0.35rem");
    expect(panelRule).toContain("border: 1px solid var(--border)");
    expect(panelRule).toContain("border-radius: 1.5rem");
    expect(panelRule).toContain("background: color-mix(in srgb, var(--card) 88%, transparent)");
    expect(panelRule).toContain("-webkit-backdrop-filter: blur(18px) saturate(160%)");
    expect(panelRule).toContain("backdrop-filter: blur(18px) saturate(160%)");
    expect(panelRule).toContain("pointer-events: auto");
    expect(panelRule).toContain("box-shadow: 0 8px 24px rgb(20 24 40 / 10%)");

    expect(clearanceRule).toContain("padding-bottom: calc(6rem + env(safe-area-inset-bottom, 0px))");
    expect(shellSource).toContain('className={cn(\n                      "nav-clearance"');
    expect(shellSource).not.toContain('shrink-0 lg:hidden');
  });

  it("keeps destination labels at least 12px and header icon buttons at least 44px", () => {
    const label = rule(shellCss, ".destination-button");
    expect(label).toContain("font-size: 0.75rem");
    expect(label).not.toContain("font-size: 0.625rem");
    expect(buttonSource).toContain('icon: "size-11"');
    expect(buttonSource).not.toContain('icon: "size-9"');
    expect(appMenuSource).toContain("size-11");
    expect(appMenuSource).not.toContain('className={cn("size-10 shrink-0 p-0"');
    expect(shellSource).toContain('size="icon"');
  });
});
