import { Circle, icons, type LucideIcon } from "lucide-react";

const registry = icons as unknown as Record<string, LucideIcon>;

/** A familiar first page; the full registry stays available through search. */
const FIRST_PAGE = [
  "house",
  "sun",
  "moon",
  "flame",
  "sparkles",
  "star",
  "heart",
  "heart-pulse",
  "dumbbell",
  "book-open",
  "book-marked",
  "graduation-cap",
  "briefcase",
  "folder-kanban",
  "wallet",
  "badge-dollar-sign",
  "clipboard-list",
  "list-checks",
  "list-todo",
  "check",
  "circle",
  "circle-check",
  "calendar",
  "calendar-days",
  "calendar-range",
  "clock",
  "timer",
  "alarm-clock",
  "bell",
  "inbox",
  "mail",
  "message-circle",
  "messages-square",
  "users",
  "user",
  "palette",
  "shapes",
  "layers",
  "layout-grid",
  "target",
  "trophy",
  "settings",
  "search",
  "pin",
  "filter",
  "package",
  "shopping-basket",
  "shopping-cart",
  "refrigerator",
  "cooking-pot",
  "utensils",
  "soap-dispenser-droplet",
  "shower-head",
  "bed-double",
  "sofa",
  "car",
  "plane",
  "train-front",
  "bike",
  "wrench",
  "hammer",
  "screwdriver",
  "trash",
  "recycle",
  "sprout",
  "tree-pine",
  "flower",
  "cloud",
  "cloud-rain",
  "snowflake",
  "wind",
  "zap",
  "droplet",
  "thermometer",
  "activity",
  "pill",
  "stethoscope",
  "bandage",
  "shield",
  "lock",
  "key",
  "eye",
  "eye-off",
  "smile",
  "meh",
  "frown",
  "thumb-up",
  "gift",
  "party-popper",
  "music",
  "camera",
  "video",
  "gamepad-2",
  "dumbbell",
  "footprints",
  "map",
  "map-pin",
  "compass",
  "navigation",
  "globe",
  "newspaper",
  "file-text",
  "notebook-pen",
  "sticky-note",
  "paperclip",
  "link",
  "box",
  "boxes",
  "archive",
  "database",
  "server",
  "cog",
  "sliders-horizontal",
  "chart-column",
  "chart-line",
  "git-branch",
  "workflow",
  "route",
  "flag",
  "milestone",
  "rocket",
  "wand-sparkles",
  "x",
] as const;

export interface IconChoice {
  /** The stored name: lowercase, kebab-case, e.g. `heart-pulse`. */
  name: string;
  icon: LucideIcon;
}

/** Lucide exports PascalCase keys; the UI stores lowercase kebab-case names. */
function storedName(key: string): string {
  return key
    .replace(/([A-Z]+)([A-Z][a-z])/g, "$1-$2")
    .replace(/([a-z0-9])([A-Z])/g, "$1-$2")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
}

/**
 * Keyed by the stored name, not by a reverse PascalCase guess. Some Lucide
 * exports (AArrowDown, for example) do not round-trip through that guess.
 */
const BY_STORED_NAME = new Map<string, LucideIcon>();
for (const [key, icon] of Object.entries(registry)) {
  if (key.endsWith("Icon") || key.startsWith("Lucide")) continue;
  const name = storedName(key);
  if (name && !BY_STORED_NAME.has(name)) BY_STORED_NAME.set(name, icon);
}

const ALL_CHOICES: IconChoice[] = [...BY_STORED_NAME.entries()]
  .sort(([a], [b]) => a.localeCompare(b))
  .map(([name, icon]) => ({ name, icon }));

const FIRST_CHOICES: IconChoice[] = [];
const seen = new Set<string>();
for (const name of FIRST_PAGE) {
  const icon = BY_STORED_NAME.get(name);
  if (!icon || seen.has(name)) continue;
  seen.add(name);
  FIRST_CHOICES.push({ name, icon });
}

export function resolveLucideIcon(name: string | null | undefined): LucideIcon {
  return (name ? BY_STORED_NAME.get(name) : undefined) ?? Circle;
}

/** Every installed Lucide icon is searchable; an empty query starts with the familiar set. */
export function iconChoices(query: string | null | undefined): IconChoice[] {
  const needle = (query ?? "").trim().toLowerCase().replace(/[\s_]+/g, "-");
  if (!needle) return FIRST_CHOICES;
  return ALL_CHOICES.filter((choice) => choice.name.includes(needle));
}
