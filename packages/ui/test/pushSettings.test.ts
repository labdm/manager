import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { withTimeout } from "../src/pushClient";

const read = (path: string): string => readFileSync(resolve(process.cwd(), path), "utf8");

describe("notification settings", () => {
  it("uses explicit permission state instead of a permanently visible enable button", () => {
    const settings = read("src/MenuPages.tsx");
    expect(settings).toContain("usePushCapability()");
    expect(settings).toContain('label = !vapidPublicKey');
    expect(settings).toContain('capability.permission === "denied"');
    expect(settings).toContain("{isOn ? (");
    expect(settings).toContain("Turn off");
    expect(settings).toContain("Turn on");
    expect(settings).toContain("disabled={!server?.subscribed}");
  });

  it("only asks for permission from the user's click", () => {
    const client = read("src/pushClient.ts");
    expect(client.match(/Notification\.requestPermission\(\)/g)).toHaveLength(1);
    expect(client).toContain("/** Must run from a click or tap.");
  });

  it("exposes the server subscription state to Settings", () => {
    const backend = read("../backend/convex/push.ts");
    const api = read("src/homeApi.ts");
    expect(backend).toContain("export const status = query({");
    expect(api).toContain('"push:status"');
    expect(api).toContain('"push:unsubscribe"');
  });

  it("drops this device's subscription before sign-out", () => {
    const page = read("src/TasksPage.tsx");
    expect(page).toContain("removePushSubscriptionRef");
    expect(page).toContain("dropPushSubscriptionBeforeSignOut");
    expect(page.indexOf("dropPushSubscriptionBeforeSignOut")).toBeLessThan(
      page.indexOf("signOut()"),
    );
    // Account-menu sign-out bypasses the Settings button, so the page also
    // drops the subscription when the session ends by any path.
    expect(page).toContain("useDropPushOnSignOut(isSignedIn)");
    const client = read("src/pushClient.ts");
    // Local unsubscribe runs even when deleting the saved endpoint fails,
    // and the whole cleanup is time-bounded so sign-out cannot hang.
    expect(client).toContain("} finally {");
    expect(client).toContain("withTimeout(cleanup, timeoutMs)");
  });

  it("bounds sign-out cleanup so a hung lookup cannot block it", async () => {
    const never = new Promise<never>(() => undefined);
    await expect(withTimeout(never, 10)).resolves.toBeUndefined();
    await expect(withTimeout(Promise.reject(new Error("offline")), 1_000)).resolves.toBeUndefined();
  });
});
