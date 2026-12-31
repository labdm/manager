import type { Id } from "@manager/backend/convex/_generated/dataModel";
import type { CalendarKind } from "@manager/backend/convex/lib/calendarKind";

export type Destination = "tasks" | "messages" | "groups" | "categories" | "resources";

/** Messages land first: the shell opens on the conversation, not the checklist. */
export const DEFAULT_DESTINATION: Destination = "messages";

export const DESTINATIONS: ReadonlyArray<{ id: Destination; label: string; icon: string }> = [
  { id: "messages", label: "Messages", icon: "message-circle" },
  { id: "tasks", label: "Tasks", icon: "list-checks" },
  { id: "groups", label: "Groups", icon: "users" },
  { id: "categories", label: "Categories", icon: "shapes" },
  { id: "resources", label: "Resources", icon: "package" },
];

export type MenuPage = "achievements" | "manage" | "settings" | "about" | "changelog";

export const MENU_ITEMS: ReadonlyArray<{ id: MenuPage; label: string }> = [
  { id: "achievements", label: "Achievements" },
  { id: "manage", label: "Manage" },
  { id: "settings", label: "Settings" },
  { id: "about", label: "About" },
  { id: "changelog", label: "Changelog" },
];

export type UpdateStatus = "idle" | "checking" | "available" | "up-to-date" | "unavailable";

export type UpdateControl = {
  status: UpdateStatus;
  available: boolean;
  onCheck: () => void | Promise<void>;
  onApply: () => void;
};

export type Chip = "all" | "daily" | "weekly" | "monthly" | "events";

export const CHIPS: ReadonlyArray<{ id: Chip; label: string }> = [
  { id: "all", label: "Quests" },
  { id: "daily", label: "Daily" },
  { id: "weekly", label: "Weekly" },
  { id: "monthly", label: "Monthly" },
  { id: "events", label: "Events" },
];

export type ActivityValue = "others" | "all" | "none";

export const ACTIVITY_OPTIONS: ReadonlyArray<{ id: ActivityValue; label: string }> = [
  { id: "others", label: "Others" },
  { id: "all", label: "All" },
  { id: "none", label: "None" },
];

export type RowType = "task" | "message" | "question" | "invite" | "progression" | "quest";

/** One anatomy for every entity. Empty slots are omitted, never placeholders. */
export interface FeedRow {
  id: string;
  type: RowType;
  title: string;
  body?: string | null;
  isNew?: boolean;
  categoryId?: string | null;
  categoryIcon?: string | null;
  categoryColor?: string | null;
  groupId?: string | null;
  progress?: string | null;
  action?: string | null;
  groupMark?: boolean;
  dueText?: string | null;
  /** Single-unit live deadline countdown, or null when there is nothing to count down to. */
  countdown?: { text: string; tone: "normal" | "soon" | "overdue"; fullDate?: string } | null;
  /** Short planned-day label such as "Today", "Tomorrow", or "Dec 1". */
  plannedLabel?: string | null;
  resourceDelta?: string | null;
  questMark?: boolean;
  taskId?: Id<"tasks"> | string;
  alertId?: string;
  /** In-app message deep link, for example an invitation's Groups destination. */
  url?: string;
  inviteId?: string;
  progressionId?: string;
  questionId?: string;
  options?: ReadonlyArray<{ id: string; label: string }>;
  questId?: string;
  steps?: ReadonlyArray<{ id: string; title: string; done: boolean }>;
  done?: boolean;
  origin?: string | null;
  waiting?: boolean;
  waitingReason?: string | null;
  routineKind?: string | null;
  hint?: string | null;
}

export interface GroupMemberPreview {
  id: string;
  name?: string;
  email?: string;
  role?: string;
  isSelf?: boolean;
}

export interface GroupItem {
  id: string;
  name: string;
  isDefault?: boolean;
  role?: string;
  canInvite?: boolean;
  canManage?: boolean;
  icon?: string | null;
  color?: string | null;
  memberCount?: number;
  members?: GroupMemberPreview[];
}

export interface InviteItem {
  id: string;
  groupId: string;
  email?: string;
  status?: string;
  seenAt?: number | null;
  origin?: string | null;
  groupName?: string | null;
}

export interface AlertRecord {
  id: string;
  title: string;
  body?: string | null;
  kind?: "note" | "activity" | string | null;
  seenAt?: number | null;
  origin?: string | null;
  source?: string | null;
  groupId?: string | null;
  categoryId?: string | null;
  categoryIcon?: string | null;
  categoryColor?: string | null;
}

export interface RoutingItem {
  id: string;
  name: string;
  trigger?: string;
  cadence?: string;
  executionKind?: string;
  title?: string;
}

export interface CategoryRecord {
  id: string;
  name?: string;
  title?: string;
  icon?: string | null;
  color?: string | null;
  groupId?: string | null;
}

export interface ResourceRecord {
  id: string;
  title: string;
  quantity?: number | null;
  unit?: string | null;
  icon?: string | null;
  color?: string | null;
}

export const FORM_KINDS = [
  "task",
  "editTask",
  "message",
  "editMessage",
  "group",
  "editGroup",
  "deleteGroup",
  "invite",
  "category",
  "resource",
  "routing",
  "quest",
  "progression",
] as const;

export type FormKind = (typeof FORM_KINDS)[number];

export interface TaskFormDraft {
  title: string;
  /** Task, or a calendar kind that must be stored as an event. */
  itemKind: "task" | CalendarKind;
  groupId?: string;
  categoryId?: string;
  notes?: string;
  location?: string;
  deadline?: string;
  priority?: string;
  plannedDay: string;
  /** datetime-local. Used when itemKind is a calendar event. */
  startsAt: string;
  /** datetime-local. Used when itemKind is a calendar event. */
  endsAt: string;
  routine: "none" | "daily" | "weekly" | "monthly" | "interval";
  every: number;
  everyUnit: "days" | "weeks";
  waiting: boolean;
  waitingReason: string;
  remindAt: string;
  remindTime: string;
}
