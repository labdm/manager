import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { SectionMeter } from "../src/SectionMeter";

describe("section meter visuals", () => {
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

    const stepples = container.querySelectorAll(".section-meter-stepple");
    expect(stepples).toHaveLength(3);
    expect(stepples[0].classList.contains("is-reached")).toBe(true);
    expect(stepples[1].classList.contains("is-reached")).toBe(false);
    expect(stepples[2].classList.contains("is-reached")).toBe(false);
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
    expect(container.querySelectorAll(".section-meter-stepple.is-reached")).toHaveLength(3);
    expect(screen.getByRole("status").textContent).toContain("Section complete");
  });
});
