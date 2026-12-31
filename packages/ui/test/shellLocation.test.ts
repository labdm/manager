import { afterEach, describe, expect, it } from "vitest";
import { nextTaskSlice, readShellLocation, writeShellLocation } from "../src/shellLocation";

afterEach(() => {
  window.history.replaceState({}, "", "/");
});

describe("inbound shell links", () => {
  it("sends a task reminder to Tasks and keeps the id for the slice search", () => {
    const location = readShellLocation("?task=daily-1");
    expect(location.destination).toBe("tasks");
    expect(location.taskId).toBe("daily-1");
    expect(location.chip).toBe("all");
    expect(location.form).toBeUndefined();
  });

  it("opens the task form from the install shortcut", () => {
    const location = readShellLocation("?compose=task");
    expect(location.destination).toBe("tasks");
    expect(location.form).toBe("task");
    expect(location.taskId).toBeUndefined();
  });

  it("opens Messages when the shortcut uses tab=messages", () => {
    const location = readShellLocation("?tab=messages");
    expect(location.destination).toBe("messages");
    expect(location.chip).toBe("all");
  });

  it("still treats a real chip id as a filter", () => {
    expect(readShellLocation("?tab=weekly").chip).toBe("weekly");
    expect(readShellLocation("?view=tasks&tab=monthly").destination).toBe("tasks");
    expect(readShellLocation("?view=groups&tab=messages").destination).toBe("groups");
  });

  it("walks quests, then daily, weekly, and monthly", () => {
    expect(nextTaskSlice([])).toBe("all");
    expect(nextTaskSlice(["all"])).toBe("daily");
    expect(nextTaskSlice(["all", "daily"])).toBe("weekly");
    expect(nextTaskSlice(["all", "daily", "weekly"])).toBe("monthly");
    expect(nextTaskSlice(["all", "daily", "weekly", "monthly"])).toBeNull();
  });

  it("drops the inbound aliases once the shell has applied them", () => {
    window.history.replaceState({}, "", "/?compose=task&task=daily-1");
    writeShellLocation({ destination: "tasks", chip: "daily", form: "task" });
    const params = new URLSearchParams(window.location.search);
    expect(params.get("compose")).toBeNull();
    expect(params.get("task")).toBeNull();
    expect(params.get("view")).toBe("tasks");
    expect(params.get("tab")).toBe("daily");
    expect(params.get("form")).toBe("task");
  });

  it("keeps a reminder id in the URL while its search is pending", () => {
    window.history.replaceState({}, "", "/?task=daily-1");
    writeShellLocation({ destination: "tasks", chip: "all", taskId: "daily-1" });
    expect(new URLSearchParams(window.location.search).get("task")).toBe("daily-1");
    // Once resolved, the id is dropped so it does not reopen later.
    writeShellLocation({ destination: "tasks", chip: "daily" });
    expect(new URLSearchParams(window.location.search).get("task")).toBeNull();
  });
});
