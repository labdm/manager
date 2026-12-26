import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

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
    expect(page).toContain("unsubscribeFromPush");
    expect(page.indexOf("removePush")).toBeLessThan(page.indexOf("signOut()"));
  });
});
