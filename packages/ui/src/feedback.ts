const SOUND_KEY = "manager.sound.muted";
const HAPTIC_KEY_PREFIX = "manager.haptics.";

export type HapticPatternId =
  | "off"
  | "tap"
  | "soft"
  | "crisp"
  | "double"
  | "triple"
  | "rising"
  | "thud"
  | "heartbeat"
  | "fanfare";

export type HapticInteraction =
  | "complete-task"
  | "reopen-task"
  | "section-clear"
  | "unblock"
  | "create-task"
  | "mark-message-read"
  | "answer-question"
  | "log-progression"
  | "add-quest-step"
  | "navigation";

type HapticPattern = {
  id: HapticPatternId;
  label: string;
  /** Vibration pattern in ms. Empty means no vibration. */
  pattern: number[];
};

type HapticInteractionConfig = {
  id: HapticInteraction;
  label: string;
  defaultPattern: HapticPatternId;
};

export const HAPTIC_PATTERNS: readonly HapticPattern[] = [
  { id: "off", label: "Off", pattern: [] },
  { id: "tap", label: "Tap", pattern: [10] },
  { id: "soft", label: "Soft", pattern: [18] },
  { id: "crisp", label: "Crisp", pattern: [8] },
  { id: "double", label: "Double", pattern: [10, 40, 10] },
  { id: "triple", label: "Triple", pattern: [8, 30, 8, 30, 8] },
  { id: "rising", label: "Rising", pattern: [8, 30, 14, 30, 22] },
  { id: "thud", label: "Thud", pattern: [35] },
  { id: "heartbeat", label: "Heartbeat", pattern: [14, 60, 24] },
  { id: "fanfare", label: "Fanfare", pattern: [10, 30, 14, 30, 24, 50, 34] },
];

export const HAPTIC_INTERACTIONS: readonly HapticInteractionConfig[] = [
  { id: "complete-task", label: "Complete task", defaultPattern: "tap" },
  { id: "reopen-task", label: "Reopen task", defaultPattern: "soft" },
  { id: "section-clear", label: "Section clear", defaultPattern: "fanfare" },
  { id: "unblock", label: "Unblock", defaultPattern: "crisp" },
  { id: "create-task", label: "Create task", defaultPattern: "double" },
  { id: "mark-message-read", label: "Mark message read", defaultPattern: "soft" },
  { id: "answer-question", label: "Answer question", defaultPattern: "double" },
  { id: "log-progression", label: "Log progression", defaultPattern: "tap" },
  { id: "add-quest-step", label: "Add quest step", defaultPattern: "double" },
  { id: "navigation", label: "Navigation", defaultPattern: "crisp" },
];

const PATTERN_IDS = new Set<HapticPatternId>(HAPTIC_PATTERNS.map((p) => p.id));

function storageGet(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function storageSet(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Private mode can reject storage. The setting still applies this session.
  }
}

export function readSoundMuted(): boolean {
  return storageGet(SOUND_KEY) === "1";
}

export function writeSoundMuted(muted: boolean): void {
  storageSet(SOUND_KEY, muted ? "1" : "0");
}

export function prefersReducedMotion(): boolean {
  try {
    return window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
  } catch {
    return false;
  }
}

export function readHapticPattern(interaction: HapticInteraction): HapticPatternId {
  const raw = storageGet(`${HAPTIC_KEY_PREFIX}${interaction}`);
  if (raw && PATTERN_IDS.has(raw as HapticPatternId)) return raw as HapticPatternId;
  return HAPTIC_INTERACTIONS.find((item) => item.id === interaction)?.defaultPattern ?? "tap";
}

export function writeHapticPattern(interaction: HapticInteraction, id: HapticPatternId): void {
  storageSet(`${HAPTIC_KEY_PREFIX}${interaction}`, id);
}

function canVibrate(): boolean {
  try {
    return typeof navigator !== "undefined" && typeof navigator.vibrate === "function";
  } catch {
    return false;
  }
}

/** Very short WebAudio tick fallback for devices without vibration (e.g. iOS). */
function playHapticTick(pattern: readonly number[]): void {
  const Ctx =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return;
  try {
    const ctx = new Ctx();
    const start = ctx.currentTime;
    const pulses = pattern.filter((_, i) => i % 2 === 0);
    const pulse = Math.max(8, Math.min(40, pulses[0] ?? 10));
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "square";
    osc.frequency.setValueAtTime(180, start);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(0.015, start + 0.005);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + pulse / 1000);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(start);
    osc.stop(start + pulse / 1000 + 0.02);
    osc.onended = () => {
      void ctx.close();
    };
  } catch {
    // No audio device or autoplay restriction.
  }
}

export function triggerFeedback(interaction: HapticInteraction): void {
  if (prefersReducedMotion() || readSoundMuted()) return;
  const patternId = readHapticPattern(interaction);
  if (patternId === "off") return;
  const pattern = HAPTIC_PATTERNS.find((item) => item.id === patternId)?.pattern ?? [];
  if (pattern.length === 0) return;
  if (canVibrate()) {
    try {
      navigator.vibrate(pattern);
      return;
    } catch {
      // Fall through to audio tick.
    }
  }
  playHapticTick(pattern);
}

/** Short synthesized chime. No audio file. */
export function playCompleteSound(): void {
  if (readSoundMuted() || prefersReducedMotion()) return;
  const Ctx =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return;
  try {
    const ctx = new Ctx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    const start = ctx.currentTime;
    osc.frequency.setValueAtTime(523.25, start);
    osc.frequency.exponentialRampToValueAtTime(783.99, start + 0.12);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(0.06, start + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.28);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(start);
    osc.stop(start + 0.3);
    osc.onended = () => {
      void ctx.close();
    };
  } catch {
    // Autoplay policies and missing devices stay silent.
  }
}

/** Compatibility export. Prefer triggerFeedback for new interaction-specific haptics. */
export function vibrateComplete(sectionClear: boolean): void {
  triggerFeedback(sectionClear ? "section-clear" : "complete-task");
}
