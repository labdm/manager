import { Circle, type LucideIcon } from "lucide-react";
import { createElement, useEffect, useState, type ReactElement } from "react";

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

/**
 * The full Lucide registry is most of the web bundle, so neither it nor
 * the per-icon import map ships in the initial chunk. The map loads as
 * its own chunk on first use, and each icon loads as a tiny chunk of its
 * own. Until an icon arrives it renders as Circle; the hooks below
 * re-render with the real icon once it lands.
 */
type IconImports = Record<
  string,
  () => Promise<{ default: LucideIcon }>
>;

let imports: IconImports | null = null;
let loadingMap: Promise<void> | null = null;
const loaded = new Map<string, LucideIcon>();
const loadingIcons = new Map<string, Promise<void>>();
const listeners = new Set<() => void>();

function notify(): void {
  for (const listener of listeners) listener();
}

export function loadIconRegistry(): Promise<void> {
  if (imports) return Promise.resolve();
  loadingMap ??= import("lucide-react/dynamicIconImports").then((module) => {
    imports = module.default as IconImports;
    notify();
  });
  return loadingMap;
}

function loadIcon(name: string): Promise<void> {
  if (loaded.has(name)) return Promise.resolve();
  const pending = loadingIcons.get(name);
  if (pending) return pending;
  const promise = loadIconRegistry()
    .then(async () => {
      const load = imports?.[name];
      if (!load) return;
      const module = await load();
      loaded.set(name, module.default);
      notify();
    })
    .catch(() => undefined);
  loadingIcons.set(name, promise);
  return promise;
}

function useIconRegistry(): void {
  const [, setTick] = useState(0);
  useEffect(() => {
    const listener = () => setTick((tick) => tick + 1);
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  }, []);
}

export function resolveLucideIcon(name: string | null | undefined): LucideIcon {
  return (name ? loaded.get(name) : undefined) ?? Circle;
}

/** Every installed Lucide icon is searchable; an empty query starts with the familiar set. */
export function iconChoices(query: string | null | undefined): IconChoice[] {
  const needle = (query ?? "").trim().toLowerCase().replace(/[\s_]+/g, "-");
  const names = !needle
    ? FIRST_PAGE.filter((name, index) => FIRST_PAGE.indexOf(name) === index)
    : Object.keys(imports ?? {})
        .filter((name) => name.includes(needle))
        .sort((a, b) => a.localeCompare(b));
  return names.map((name) => ({ name, icon: resolveLucideIcon(name) }));
}

/** resolveLucideIcon that loads the icon and re-renders when it arrives. */
export function useLucideIcon(name: string | null | undefined): LucideIcon {
  useIconRegistry();
  useEffect(() => {
    if (name) void loadIcon(name);
  }, [name]);
  return resolveLucideIcon(name);
}

/** iconChoices that loads the map and the visible icons, then re-renders. */
export function useIconChoices(query: string | null | undefined): IconChoice[] {
  useIconRegistry();
  const choices = iconChoices(query);
  const key = choices.map((choice) => choice.name).join(",");
  useEffect(() => {
    void loadIconRegistry();
    for (const name of key.split(",")) {
      if (name) void loadIcon(name);
    }
  }, [key]);
  return choices;
}

/** A stored icon by name, for lists where a hook per row is not possible. */
export function CatalogIcon({
  name,
  className,
}: {
  name: string | null | undefined;
  className?: string;
}): ReactElement {
  const Icon = useLucideIcon(name);
  return createElement(Icon, { className, "aria-hidden": true });
}
