import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  HAPTIC_INTERACTIONS,
  HAPTIC_PATTERNS,
  hapticsSupported,
  readHapticPattern,
  triggerFeedback,
  writeHapticPattern,
} from "../src/feedback";

const originalVibrate = navigator.vibrate;
const originalMatchMedia = window.matchMedia;
const originalAudioContext = window.AudioContext;

function mockMatchMedia(reduced: boolean) {
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches: reduced && query === "(prefers-reduced-motion: reduce)",
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })),
  });
}

beforeEach(() => {
  localStorage.clear();
  mockMatchMedia(false);
  Object.defineProperty(navigator, "vibrate", {
    configurable: true,
    value: vi.fn(() => true),
  });
});

afterEach(() => {
  localStorage.clear();
  Object.defineProperty(navigator, "vibrate", { configurable: true, value: originalVibrate });
  Object.defineProperty(window, "matchMedia", { configurable: true, value: originalMatchMedia });
  Object.defineProperty(window, "AudioContext", { configurable: true, value: originalAudioContext });
  vi.restoreAllMocks();
});

describe("haptic patterns", () => {
  it("exposes exactly 10 patterns and 10 interactions", () => {
    expect(HAPTIC_PATTERNS).toHaveLength(10);
    expect(HAPTIC_INTERACTIONS).toHaveLength(10);
  });

  it("reads default and persists per interaction", () => {
    expect(readHapticPattern("complete-task")).toBe("tap");
    writeHapticPattern("complete-task", "heartbeat");
    expect(readHapticPattern("complete-task")).toBe("heartbeat");
    expect(readHapticPattern("reopen-task")).toBe("soft");
  });

  it("falls back to default for invalid stored values", () => {
    localStorage.setItem("manager.haptics.complete-task", "bogus");
    expect(readHapticPattern("complete-task")).toBe("tap");
  });
});

describe("triggerFeedback", () => {
  it("vibrates with the configured pattern", () => {
    writeHapticPattern("create-task", "double");
    triggerFeedback("create-task");
    expect(navigator.vibrate).toHaveBeenCalledWith([10, 40, 10]);
  });

  it("does nothing when pattern is Off", () => {
    writeHapticPattern("navigation", "off");
    triggerFeedback("navigation");
    expect(navigator.vibrate).not.toHaveBeenCalled();
  });

  it("respects prefers-reduced-motion", () => {
    mockMatchMedia(true);
    triggerFeedback("complete-task");
    expect(navigator.vibrate).not.toHaveBeenCalled();
  });

  it("is independent of the sound mute setting", () => {
    localStorage.setItem("manager.sound.muted", "1");
    triggerFeedback("complete-task");
    expect(navigator.vibrate).toHaveBeenCalledWith([10]);
  });

  it("stays silent when the browser has no vibration API", () => {
    Object.defineProperty(navigator, "vibrate", { configurable: true, value: undefined });
    const AudioCtx = vi.fn();
    Object.defineProperty(window, "AudioContext", { configurable: true, value: AudioCtx });

    expect(hapticsSupported()).toBe(false);
    expect(() => triggerFeedback("complete-task")).not.toThrow();
    expect(AudioCtx).not.toHaveBeenCalled();
  });
});
