import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { SectionMeter } from "../src/SectionMeter";

const meterCss = readFileSync(resolve(process.cwd(), "src/sectionMeter.css"), "utf8");

describe("section meter visuals", () => {
  it("uses a full-width track and exactly two concentric circles per knob", () => {
    expect(meterCss).toMatch(/\.section-meter-track\s*\{[^}]*width:\s*100%/);
    const knobRule = meterCss.match(/\.section-meter-knob\s*\{[^}]*\}/)?.[0] ?? "";
    const innerRule =
      meterCss
        .split(/\n\s*\n/)
        .map((block) => block.trim())
        .find((block) => block.startsWith(".section-meter-knob-inner {")) ?? "";

    expect(knobRule).not.toContain("display: grid");
    expect(innerRule).toContain("top: 50%");
    expect(innerRule).toContain("left: 50%");
    expect(innerRule).toContain("transform: translate(-50%, -50%)");
    expect(meterCss).not.toContain("section-meter-gloss");
    expect(meterCss).not.toContain("knob-pop");
    expect(meterCss).not.toContain("knob-halo");
    expect(meterCss).not.toContain(".section-meter-knob.is-reached::after");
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

    expect(container.querySelector(".section-meter-gloss")).toBeNull();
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
    expect(container.querySelector('[role="status"]')).toBeNull();
  });

  it("puts the reset countdown beside the counter under the progress track", () => {
    const { container } = render(
      <SectionMeter
        rows={[
          { id: "a", type: "task", done: true },
          { id: "b", type: "task" },
          { id: "c", type: "task" },
        ]}
        resetText="reset in 4d"
      />,
    );

    const footer = container.querySelector(".section-meter-footer");
    expect(footer?.textContent).toContain("1 of 3");
    expect(footer?.querySelector(".section-meter-reset")?.textContent).toBe("reset in 4d");
    expect(meterCss).toMatch(/\.section-meter-footer\s*\{[^}]*justify-content:\s*space-between/);
  });
});
