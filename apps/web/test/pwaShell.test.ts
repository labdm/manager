import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const read = (path: string): string => readFileSync(resolve(process.cwd(), path), "utf8");

describe("mobile web shell", () => {
  it("declares the full Apple home-screen contract", () => {
    const html = read("index.html");
    expect(html).toContain('<meta name="theme-color" content="#fcfbf8" />');
    expect(html).toContain('<meta name="apple-mobile-web-app-capable" content="yes" />');
    expect(html).toContain('<meta name="apple-mobile-web-app-title" content="Manager" />');
    expect(html).toContain('<meta name="apple-mobile-web-app-status-bar-style" content="default" />');
    expect(html).toContain('<link rel="apple-touch-icon" href="/icons/apple-touch-icon.png" />');
    expect(html.match(/rel="apple-touch-startup-image"/g)?.length).toBe(30);
    expect(html).toContain('(orientation: landscape) and (prefers-color-scheme: light)" href="/splash/splash-2732x2048.png"');
    expect(html).toContain('(orientation: landscape) and (prefers-color-scheme: dark)" href="/splash/splash-dark-2048x1536.png"');
    expect(html).not.toContain("(device-width: 390px) and (device-height: 844px) and (-webkit-device-pixel-ratio: 3) and (orientation: landscape)");
  });

  it("ships both light and dark launch images", () => {
    for (const [width, height] of [[1284, 2778], [1179, 2556], [2048, 2732], [2732, 2048]] as const) {
      expect(existsSync(resolve(process.cwd(), `public/splash/splash-${width}x${height}.png`))).toBe(true);
      expect(existsSync(resolve(process.cwd(), `public/splash/splash-dark-${width}x${height}.png`))).toBe(true);
    }
  });

  it("has an animated first-paint splash that React dismisses", () => {
    expect(read("index.html")).toContain('id="boot-splash"');
    expect(read("src/index.css")).toContain("html.boot-done #boot-splash");
    expect(read("src/main.tsx")).toContain('classList.add("boot-done")');
  });

  it("has a maskable icon and an installable manifest", () => {
    const manifest = JSON.parse(read("public/manifest.webmanifest")) as {
      name: string;
      short_name: string;
      display: string;
      theme_color: string;
      icons: Array<{ purpose: string }>;
    };
    expect(manifest.name).toBe("Manager");
    expect(manifest.short_name).toBe("Manager");
    expect(manifest.display).toBe("standalone");
    expect(manifest.theme_color).toBe("#fcfbf8");
    expect(manifest).not.toHaveProperty("orientation");
    expect(manifest.icons.some((icon) => icon.purpose === "maskable")).toBe(true);
  });

  it("points install shortcuts at shell routes", () => {
    const manifest = JSON.parse(read("public/manifest.webmanifest")) as {
      shortcuts: Array<{ name: string; url: string }>;
    };
    expect(manifest.shortcuts).toEqual([
      expect.objectContaining({ name: "New task", url: "/?view=tasks&form=task" }),
      expect.objectContaining({ name: "Messages", url: "/?view=messages" }),
    ]);
  });

  it("opens the notification URL when the focused window cannot navigate", () => {
    const worker = read("public/sw.js");
    expect(worker).toContain("async function openNotificationUrl");
    expect(worker).toContain("await clients.openWindow(url)");
    expect(worker).toContain("event.waitUntil(openNotificationUrl(self.clients, self.location.origin, url))");
  });

  it("pre-caches hashed assets and honours motion and data-saving preferences", () => {
    expect(read("public/sw.js")).toContain('const ASSETS = "__MANAGER_ASSET_LIST__";');
    const styles = read("../../packages/ui/src/styles.css");
    expect(styles).toContain("@media (prefers-reduced-motion: reduce)");
    expect(styles).toContain('html[data-saver="true"]');
  });
});
