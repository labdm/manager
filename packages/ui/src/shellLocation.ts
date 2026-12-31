import {
  CHIPS,
  DEFAULT_DESTINATION,
  DESTINATIONS,
  FORM_KINDS,
  MENU_ITEMS,
  type Chip,
  type Destination,
  type FormKind,
  type MenuPage,
} from "./shellTypes";

/**
 * The shell keeps its place in the URL so a refresh returns to the same
 * screen. Query keys are short. Inbound aliases (`task`, `compose`, and
 * `tab=messages`) are read once and then dropped so they do not stick.
 */
const KEYS = {
  destination: "view",
  chip: "tab",
  group: "group",
  selectedGroup: "open",
  menuPage: "page",
  selected: "item",
  form: "form",
} as const;

/** Slices a `?task=` reminder may live in. Interval tasks sit on Daily or Weekly. */
export const TASK_LINK_SLICES: readonly Chip[] = ["all", "daily", "weekly", "monthly"];

export function nextTaskSlice(tried: readonly Chip[]): Chip | null {
  return TASK_LINK_SLICES.find((chip) => !tried.includes(chip)) ?? null;
}

export interface ShellLocation {
  destination: Destination;
  chip: Chip;
  groupId?: string;
  selectedGroupId?: string;
  menuPage?: MenuPage;
  selectedId?: string;
  form?: FormKind;
  /** Set by `?task=<id>`. The shell opens that task on the slice that contains it. */
  taskId?: string;
}

function value(params: URLSearchParams, key: string): string | undefined {
  const raw = params.get(key)?.trim();
  return raw ? raw : undefined;
}

function oneOf<T extends string>(choices: readonly T[], raw?: string): T | undefined {
  return choices.find((choice) => choice === raw);
}

export function readShellLocation(search: string): ShellLocation {
  const params = new URLSearchParams(search);
  const explicitDestination = oneOf(
    DESTINATIONS.map((item) => item.id),
    value(params, KEYS.destination),
  );
  const tabRaw = value(params, KEYS.chip);
  const compose = value(params, "compose");
  const taskId = value(params, "task");
  const chip = oneOf(CHIPS.map((item) => item.id), tabRaw) ?? "all";
  let destination: Destination = explicitDestination ?? DEFAULT_DESTINATION;
  let form = oneOf(FORM_KINDS, value(params, KEYS.form));

  // A reminder names a task. Open it on Tasks; the chip is chosen after the slice search.
  if (!explicitDestination && taskId) destination = "tasks";
  // The install shortcut uses `tab=messages`, which is not a chip id.
  else if (!explicitDestination && tabRaw === "messages") destination = "messages";

  // `?compose=task` opens the task form. A task reminder wins when both are present.
  if (!form && compose === "task" && !taskId) {
    form = "task";
    if (!explicitDestination) destination = "tasks";
  }

  return {
    destination,
    chip,
    groupId: value(params, KEYS.group),
    selectedGroupId: value(params, KEYS.selectedGroup),
    menuPage: oneOf(
      MENU_ITEMS.map((item) => item.id),
      value(params, KEYS.menuPage),
    ),
    selectedId: value(params, KEYS.selected),
    form,
    taskId,
  };
}

export function writeShellLocation(location: ShellLocation): void {
  if (typeof window === "undefined") return;
  const params = new URLSearchParams(window.location.search);
  for (const key of Object.values(KEYS)) params.delete(key);
  // Aliases are applied on the way in. Leaving them in the URL would reopen
  // the form or the reminder after the person navigates away. A reminder id
  // stays until its slice search resolves, so a reload mid-search can retry.
  params.delete("compose");
  params.delete("task");
  if (location.taskId) params.set("task", location.taskId);

  if (location.destination !== DEFAULT_DESTINATION) params.set(KEYS.destination, location.destination);
  if (location.chip !== "all") params.set(KEYS.chip, location.chip);
  if (location.groupId) params.set(KEYS.group, location.groupId);
  if (location.selectedGroupId) params.set(KEYS.selectedGroup, location.selectedGroupId);
  if (location.menuPage) params.set(KEYS.menuPage, location.menuPage);
  if (location.selectedId) params.set(KEYS.selected, location.selectedId);
  if (location.form) params.set(KEYS.form, location.form);

  const query = params.toString();
  const href = `${window.location.pathname}${query ? `?${query}` : ""}${window.location.hash}`;
  if (href !== `${window.location.pathname}${window.location.search}${window.location.hash}`) {
    window.history.replaceState(window.history.state, "", href);
  }
}
