import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, it, vi } from "vitest";
import { AppErrorBoundary, friendlyError, GlobalErrorReporter, reportError } from "../src/ErrorReporting";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

it("keeps a calendar refusal that arrived inside a Convex error", () => {
  const wrapped =
    "[CONVEX M(tasks:create)] [Request ID: abc] Server Error Uncaught Error: A lesson belongs on the calendar, not in tasks.";
  expect(friendlyError(new Error(wrapped), "Could not create the task")).toBe(
    "A lesson belongs on the calendar, not in tasks.",
  );
});

it("shows a render error and recovers on retry", async () => {
  const user = userEvent.setup();
  vi.spyOn(console, "error").mockImplementation(() => {});
  let shouldThrow = true;
  function MaybeBroken() {
    if (shouldThrow) throw new Error("Render exploded");
    return <p>Recovered</p>;
  }

  render(
    <AppErrorBoundary>
      <MaybeBroken />
    </AppErrorBoundary>
  );

  expect(await screen.findByText("Render exploded")).toBeTruthy();
  shouldThrow = false;
  await user.click(screen.getByRole("button", { name: "Try again" }));
  expect(await screen.findByText("Recovered")).toBeTruthy();
});

it("shows uncaught runtime and promise errors", async () => {
  const user = userEvent.setup();
  vi.spyOn(console, "error").mockImplementation(() => {});
  render(
    <GlobalErrorReporter>
      <p>App</p>
    </GlobalErrorReporter>
  );

  const errorEvent = new Event("error");
  Object.defineProperty(errorEvent, "error", { value: new Error("Script failed") });
  window.dispatchEvent(errorEvent);
  expect(await screen.findByText("Script failed")).toBeTruthy();

  const rejectionEvent = new Event("unhandledrejection");
  Object.defineProperty(rejectionEvent, "reason", { value: "Promise failed" });
  window.dispatchEvent(rejectionEvent);
  expect(await screen.findByText("Promise failed")).toBeTruthy();

  await user.click(screen.getByRole("button", { name: "Dismiss" }));
  expect(screen.queryByRole("alert")).toBeNull();
});

it("shows errors reported from app code", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  render(
    <GlobalErrorReporter>
      <p>App</p>
    </GlobalErrorReporter>
  );

  reportError(new Error("Could not create the group"), "app");
  expect(await screen.findByText("Could not create the group")).toBeTruthy();
});
