import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { SectionMeter } from "../src/SectionMeter";

const meterCss = readFileSync(resolve(process.cwd(), "src/sectionMeter.css"), "utf8");

describe("section meter visuals", () => {
  it("uses a full-width track and concentric two-circle knobs", () => {
    expect(meterCss).toMatch(/\.section-meter-track\s*\{[^}]*width:\s*100%/);
    expect(meterCss).toContain(".section-meter-knob-outer");
    expect(meterCss).toContain(".section-meter-knob-inner");
  });

  it("reaches a milestone only at its threshold and keeps the prize locked", () => {
    const { container } = render(
      <SectionMeter
        rows={[
          { id: "a", type: "task", done: true },
          { id: "b", type: "task" },
          { id: "c", type: "task" },
          { id: "d", type: "task" },
        ]}
      />,
    );

    const knobs = container.querySelectorAll(".section-meter-knob");
    expect(knobs).toHaveLength(3);
    for (const knob of knobs) {
      expect(knob.querySelector(".section-meter-knob-outer")).not.toBeNull();
      expect(knob.querySelector(".section-meter-knob-inner")).not.toBeNull();
    }
    expect(knobs[0].classList.contains("is-reached")).toBe(true);
    expect(knobs[1].classList.contains("is-reached")).toBe(false);
    expect(knobs[2].classList.contains("is-reached")).toBe(false);
    expect(container.querySelector(".section-meter-prize")?.getAttribute("data-unlocked")).toBe("false");
  });

  it("fills and unlocks the prize once the meter reaches 100%", () => {
    const { container } = render(
      <SectionMeter
        rows={[
          { id: "a", type: "task", done: true },
          { id: "b", type: "task", done: true },
        ]}
      />,
    );

    expect(container.querySelector(".section-meter-prize")?.getAttribute("data-unlocked")).toBe("true");
    expect(container.querySelectorAll(".section-meter-knob.is-reached")).toHaveLength(3);
    expect(screen.getByRole("status").textContent).toContain("Section complete");
  });
});
