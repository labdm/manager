import { describe, expect, it } from "vitest";
import { withTimeout } from "../src/pushClient";

describe("notification settings", () => {
  it("bounds sign-out cleanup so a hung lookup cannot block it", async () => {
    const never = new Promise<never>(() => undefined);
    await expect(withTimeout(never, 10)).resolves.toBeUndefined();
    await expect(withTimeout(Promise.reject(new Error("offline")), 1_000)).resolves.toBeUndefined();
  });
});
