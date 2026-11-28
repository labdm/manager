import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Tabs, TabsList, TabsTrigger } from "../src/components/ui/tabs";

const read = (path: string): string => readFileSync(resolve(process.cwd(), path), "utf8");
const shellCss = read("src/shell.css");
const shellSource = read("src/Shell.tsx");
const appMenuSource = read("src/AppMenu.tsx");

const rule = (css: string, selector: string): string =>
  css.match(new RegExp(`${selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\s*\\{[^}]*\\}`))?.[0] ?? "";

describe("shell chrome", () => {
  it("draws top tab buttons directly on the paper canvas", () => {
    const { container } = render(
      <Tabs defaultValue="daily">
        <TabsList>
          <TabsTrigger value="daily">Daily</TabsTrigger>
        </TabsList>
      </Tabs>,
    );
    const list = container.querySelector('[role="tablist"]');
    const trigger = container.querySelector('[role="tab"]');

    expect(list?.className).not.toContain("bg-muted");
    expect(list?.className).not.toContain("text-muted-foreground");
    expect(list?.className.split(/\s+/)).not.toContain("p-1");
    expect(trigger?.className).toContain("data-[state=active]:bg-transparent");
    expect(trigger?.className).not.toContain("data-[state=active]:bg-background");
    expect(trigger?.className).not.toContain("data-[state=active]:shadow-sm");
  });

  it("keeps top buttons as clean ghost controls like the sidebar", () => {
    expect(shellSource).toContain('variant="ghost"');
    expect(shellSource).not.toContain('variant="outline"\n                      size="sm"\n                      aria-label="Group switcher"');
    expect(appMenuSource).not.toContain('variant="outline"');
    expect(shellSource).not.toContain('<Badge variant="secondary">{count}</Badge>');
  });

  it("floats a raised, transparent nav over the list instead of reserving a layout block", () => {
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
    expect(panelRule).toContain("background: transparent");
    expect(panelRule).toContain("pointer-events: auto");
    expect(panelRule).toContain("box-shadow: none");
    expect(panelRule).not.toContain("box-shadow: 0");

    expect(clearanceRule).toContain("padding-bottom: calc(6rem + env(safe-area-inset-bottom, 0px))");
    expect(shellSource).toContain('className={cn(\n                      "nav-clearance"');
    expect(shellSource).not.toContain('shrink-0 lg:hidden');
  });
});
