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
 * screen. Query keys are short and unknown keys (such as a `task` deep link)
 * are preserved.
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

export interface ShellLocation {
  destination: Destination;
  chip: Chip;
  groupId?: string;
  selectedGroupId?: string;
  menuPage?: MenuPage;
  selectedId?: string;
  form?: FormKind;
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
  return {
    destination:
      oneOf(
        DESTINATIONS.map((item) => item.id),
        value(params, KEYS.destination),
      ) ?? DEFAULT_DESTINATION,
    chip: oneOf(CHIPS.map((item) => item.id), value(params, KEYS.chip)) ?? "all",
    groupId: value(params, KEYS.group),
    selectedGroupId: value(params, KEYS.selectedGroup),
    menuPage: oneOf(
      MENU_ITEMS.map((item) => item.id),
      value(params, KEYS.menuPage),
    ),
    selectedId: value(params, KEYS.selected),
    form: oneOf(FORM_KINDS, value(params, KEYS.form)),
  };
}

export function writeShellLocation(location: ShellLocation): void {
  if (typeof window === "undefined") return;
  const params = new URLSearchParams(window.location.search);
  for (const key of Object.values(KEYS)) params.delete(key);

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
