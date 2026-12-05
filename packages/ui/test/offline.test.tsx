import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  connection: { hasEverConnected: true, isWebSocketConnected: true },
  listeners: new Set<(value: { hasEverConnected: boolean; isWebSocketConnected: boolean }) => void>(),
  mutate: vi.fn().mockResolvedValue("ok"),
}));

vi.mock("convex/react", () => ({
  useConvex: () => ({
    connectionState: () => state.connection,
    subscribeToConnectionState: (listener: (value: typeof state.connection) => void) => {
      state.listeners.add(listener);
      return () => state.listeners.delete(listener);
    },
  }),
  useMutation: () => state.mutate,
}));

import { OFFLINE_MESSAGE, useOffline, useOnlineMutation } from "../src/offline";

const originalOnline = navigator.onLine;

afterEach(() => {
  cleanup();
  Object.defineProperty(navigator, "onLine", { configurable: true, value: originalOnline });
  state.connection = { hasEverConnected: true, isWebSocketConnected: true };
  state.mutate.mockClear();
});

function setOnline(value: boolean) {
  Object.defineProperty(navigator, "onLine", { configurable: true, value });
}

describe("offline state", () => {
  it("follows browser online and offline events", () => {
    setOnline(true);
    const { result } = renderHook(() => useOffline());
    expect(result.current).toBe(false);

    setOnline(false);
    act(() => window.dispatchEvent(new Event("offline")));
    expect(result.current).toBe(true);

    setOnline(true);
    act(() => window.dispatchEvent(new Event("online")));
    expect(result.current).toBe(false);
  });

  it("does not treat the first connection attempt as offline", () => {
    setOnline(true);
    state.connection = { hasEverConnected: false, isWebSocketConnected: false };
    const { result } = renderHook(() => useOffline());
    expect(result.current).toBe(false);
  });

  it("blocks mutations when the websocket drops after the first connect", async () => {
    setOnline(true);
    const { result } = renderHook(() => ({
      offline: useOffline(),
      mutate: useOnlineMutation({} as never),
    }));
    expect(result.current.offline).toBe(false);

    state.connection = { hasEverConnected: true, isWebSocketConnected: false };
    act(() => {
      for (const listener of state.listeners) listener(state.connection);
    });
    expect(result.current.offline).toBe(true);
    await expect(result.current.mutate({} as never)).rejects.toThrow(OFFLINE_MESSAGE);
    expect(state.mutate).not.toHaveBeenCalled();
  });

  it("blocks mutations before Convex can queue them for replay", async () => {
    setOnline(false);
    const { result } = renderHook(() => ({
      offline: useOffline(),
      mutate: useOnlineMutation({} as never),
    }));
    await expect(result.current.mutate({} as never)).rejects.toThrow(OFFLINE_MESSAGE);
    expect(state.mutate).not.toHaveBeenCalled();

    setOnline(true);
    act(() => window.dispatchEvent(new Event("online")));
    await expect(result.current.mutate({} as never)).resolves.toBe("ok");
    expect(state.mutate).toHaveBeenCalledTimes(1);
  });
});
