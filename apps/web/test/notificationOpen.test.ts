import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it, vi } from "vitest";

type Focused = { navigate?: (url: string) => Promise<void> };
type Client = { url: string; focus?: () => Promise<Focused | null>; navigate?: (url: string) => Promise<unknown> };

function loadOpenNotificationUrl() {
  const source = readFileSync(resolve(process.cwd(), "public/sw.js"), "utf8");
  const start = source.indexOf("async function openNotificationUrl");
  const end = source.indexOf('self.addEventListener("notificationclick"', start);
  if (start < 0 || end < 0) throw new Error("notification click helper is missing");
  return new Function(`${source.slice(start, end)}; return openNotificationUrl;`)() as (
    clients: {
      matchAll: (query: { type: "window"; includeUncontrolled: true }) => Promise<Client[]>;
      openWindow: (url: string) => Promise<unknown>;
    },
    origin: string,
    url: string,
  ) => Promise<void>;
}

const origin = "https://manager.labdm.dev";
const url = "https://manager.labdm.dev/?task=daily-1";

describe("notification click", () => {
  const openNotificationUrl = loadOpenNotificationUrl();

  it("navigates the focused window when it can", async () => {
    const navigate = vi.fn(async () => undefined);
    const openWindow = vi.fn(async () => undefined);
    await openNotificationUrl(
      {
        matchAll: async () => [{ url: `${origin}/`, focus: async () => ({ navigate }) }],
        openWindow,
      },
      origin,
      url,
    );
    expect(navigate).toHaveBeenCalledWith(url);
    expect(openWindow).not.toHaveBeenCalled();
  });

  it("opens the URL when the focused window cannot navigate", async () => {
    const openWindow = vi.fn(async () => undefined);
    await openNotificationUrl(
      {
        matchAll: async () => [{ url: `${origin}/`, focus: async () => ({}) }],
        openWindow,
      },
      origin,
      url,
    );
    expect(openWindow).toHaveBeenCalledWith(url);
  });

  it("opens the URL when navigate rejects", async () => {
    const openWindow = vi.fn(async () => undefined);
    await openNotificationUrl(
      {
        matchAll: async () => [
          {
            url: `${origin}/`,
            focus: async () => ({
              navigate: async () => {
                throw new Error("navigate failed");
              },
            }),
          },
        ],
        openWindow,
      },
      origin,
      url,
    );
    expect(openWindow).toHaveBeenCalledWith(url);
  });

  it("opens the URL when focus resolves to null", async () => {
    const openWindow = vi.fn(async () => undefined);
    await openNotificationUrl(
      {
        matchAll: async () => [{ url: `${origin}/`, focus: async () => null }],
        openWindow,
      },
      origin,
      url,
    );
    expect(openWindow).toHaveBeenCalledWith(url);
  });

  it("opens the URL when focus rejects", async () => {
    const openWindow = vi.fn(async () => undefined);
    await openNotificationUrl(
      {
        matchAll: async () => [
          {
            url: `${origin}/`,
            focus: async () => {
              throw new Error("focus failed");
            },
          },
        ],
        openWindow,
      },
      origin,
      url,
    );
    expect(openWindow).toHaveBeenCalledWith(url);
  });

  it("opens a window when none is already open", async () => {
    const openWindow = vi.fn(async () => undefined);
    await openNotificationUrl({ matchAll: async () => [], openWindow }, origin, url);
    expect(openWindow).toHaveBeenCalledWith(url);
  });
});
