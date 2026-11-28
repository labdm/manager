import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Tabs, TabsList, TabsTrigger } from "../src/components/ui/tabs";

const shellCss = readFileSync(resolve(process.cwd(), "src/shell.css"), "utf8");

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
    expect(list?.className.split(/\s+/)).not.toContain("p-1");
    expect(trigger?.className).toContain("data-[state=active]:bg-transparent");
    expect(trigger?.className).not.toContain("data-[state=active]:bg-background");
  });

  it("keeps the nav bar invisible and gives only the floating panel presence", () => {
    const navRule = shellCss.match(/\.shell-main > \.destination-bar\s*\{[^}]*\}/)?.[0] ?? "";
    const panelRule = shellCss.match(/\.destination-panel\s*\{[^}]*\}/)?.[0] ?? "";

    expect(navRule).toContain("background: transparent");
    expect(navRule).not.toContain("border-top");
    expect(navRule).toContain("box-shadow: none");
    expect(navRule).not.toContain("env(safe-area-inset-bottom");

    expect(panelRule).toContain("background: var(--background)");
    expect(panelRule).toContain("border-radius: 1.5rem");
    expect(panelRule).toContain("box-shadow:");
    expect(panelRule).not.toContain("background: var(--card)");
  });
});
