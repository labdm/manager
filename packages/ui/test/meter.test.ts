import { describe, expect, it } from "vitest";
import { chipAfterSwipe } from "../src/chipSwipe";
import { meterSegments, meterSummary, sectionComplete } from "../src/meter";

describe("section meter", () => {
  it("counts tasks only and keeps waiting as its own segment", () => {
    const segments = meterSegments([
      { id: "a", type: "task", done: true },
      { id: "b", type: "task", waiting: true },
      { id: "c", type: "task" },
      { id: "m", type: "message" },
    ]);
    expect(segments).toEqual([
      { id: "a", state: "done" },
      { id: "b", state: "waiting" },
      { id: "c", state: "open" },
    ]);
    expect(sectionComplete(segments)).toBe(false);
    expect(sectionComplete([{ id: "a", state: "done" }])).toBe(true);
    expect(sectionComplete([])).toBe(false);
  });

  it("orders segments left-to-right even when open tasks come before done tasks", () => {
    const segments = meterSegments([
      { id: "open-1", type: "task" },
      { id: "done-1", type: "task", done: true },
      { id: "open-2", type: "task" },
      { id: "done-2", type: "task", done: true },
      { id: "wait-1", type: "task", waiting: true },
    ]);
    expect(segments.map((segment) => segment.id)).toEqual([
      "done-1",
      "done-2",
      "wait-1",
      "open-1",
      "open-2",
    ]);
    expect(segments.map((segment) => segment.state)).toEqual([
      "done",
      "done",
      "waiting",
      "open",
      "open",
    ]);
  });
});

describe("section meter summary", () => {
  it("computes done, waiting, open, total, percent and completeness left-to-right", () => {
    const summary = meterSummary([
      { id: "open-1", type: "task" },
      { id: "done-1", type: "task", done: true },
      { id: "done-2", type: "task", done: true },
    ]);
    expect(summary).toEqual({
      done: 2,
      waiting: 0,
      open: 1,
      total: 3,
      percent: 67,
      complete: false,
    });
  });

  it("reports full completion when every task segment is done", () => {
    const summary = meterSummary([
      { id: "done-1", type: "task", done: true },
      { id: "done-2", type: "task", done: true },
    ]);
    expect(summary).toEqual({
      done: 2,
      waiting: 0,
      open: 0,
      total: 2,
      percent: 100,
      complete: true,
    });
  });

  it("handles an empty board as an incomplete zero-percent meter", () => {
    expect(meterSummary([])).toEqual({
      done: 0,
      waiting: 0,
      open: 0,
      total: 0,
      percent: 0,
      complete: false,
    });
  });

  it("accepts an explicit completion target", () => {
    const summary = meterSummary(
      [
        { id: "done-1", type: "task", done: true },
        { id: "open-1", type: "task" },
      ],
      2,
    );
    expect(summary).toEqual({
      done: 1,
      waiting: 0,
      open: 1,
      total: 2,
      percent: 50,
      complete: false,
    });
  });
});

describe("chip swipe", () => {
  it("moves to the neighbor tab and ignores a vertical drag", () => {
    expect(chipAfterSwipe("all", -80, 10)).toBe("daily");
    expect(chipAfterSwipe("daily", 80, 4)).toBe("all");
    expect(chipAfterSwipe("all", 80, 0)).toBeNull();
    expect(chipAfterSwipe("events", -90, 0)).toBeNull();
    expect(chipAfterSwipe("weekly", 10, 80)).toBeNull();
  });
});
