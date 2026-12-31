import { makeFunctionReference } from "convex/server";
import type {
  AchievementCounts,
  AlertItem,
  BoardSlice,
  BoardSliceArgs,
  BoardTask,
} from "./homeTypes";
import type { TaskCreatePayload, TaskUpdatePayload } from "./taskTypes";
import type {
  CategoryRecord,
  GroupItem,
  InviteItem,
  ResourceRecord,
  RoutingItem,
  ActivityValue,
} from "./shellTypes";

/**
 * Every call in the shell uses makeFunctionReference. Some handlers land with
 * later layout milestones; until then a rejection is shown on the detail pane
 * rather than hidden behind a local-only edit.
 */
export const ensureUserRef = makeFunctionReference<"mutation", Record<string, never>, unknown>(
  "users:ensure"
);

export const boardSliceRef = makeFunctionReference<
  "mutation",
  BoardSliceArgs,
  BoardSlice
>("board:slice");

/** Subscribable board. `board:slice` still reconciles on an explicit refresh. */
export const boardReadRef = makeFunctionReference<
  "query",
  BoardSliceArgs,
  BoardSlice | null
>("board:read");

/** Every readable task, for resolving a `?task=` reminder to its slice. */
export const listTasksRef = makeFunctionReference<
  "query",
  Record<string, never>,
  BoardTask[]
>("tasks:list");

export const markSeenRef = makeFunctionReference<
  "mutation",
  { id: string },
  { seenAt?: number } | unknown
>("tasks:markSeen");

export const toggleTaskRef = makeFunctionReference<
  "mutation",
  { id: string },
  unknown
>("tasks:toggle");

export const setWaitingRef = makeFunctionReference<
  "mutation",
  { id: string; waiting: boolean; reason?: string },
  unknown
>("tasks:setWaiting");

export const savePushSubscriptionRef = makeFunctionReference<
  "mutation",
  { endpoint: string; p256dh: string; auth: string; expirationTime?: number },
  unknown
>("push:subscribe");

export const sendTestPushRef = makeFunctionReference<
  "mutation",
  Record<string, never>,
  unknown
>("push:sendTest");

export const pushStatusRef = makeFunctionReference<
  "query",
  Record<string, never>,
  { subscribed: boolean; endpoints: string[] }
>("push:status");

export const removePushSubscriptionRef = makeFunctionReference<
  "mutation",
  { endpoint: string },
  unknown
>("push:unsubscribe");

export const removeTaskRef = makeFunctionReference<
  "mutation",
  { id: string },
  unknown
>("tasks:remove");

export const archiveTaskRef = makeFunctionReference<
  "mutation",
  { id: string },
  unknown
>("tasks:archive");

export const createTaskRef = makeFunctionReference<
  "mutation",
  TaskCreatePayload,
  { id: string }
>("tasks:create");

export const updateTaskRef = makeFunctionReference<
  "mutation",
  TaskUpdatePayload,
  unknown
>("tasks:update");

export const createRecurrenceRef = makeFunctionReference<
  "mutation",
  {
    behavior: "replace" | "stack";
    cadence: string;
    timezone: string;
    title: string;
    anchorOn?: number;
  },
  unknown
>("recurrences:create");

export const listAlertsRef = makeFunctionReference<
  "query",
  Record<string, never>,
  AlertItem[]
>("alerts:history");

export const createAlertRef = makeFunctionReference<
  "mutation",
  { title: string; body?: string; categoryId?: string | null },
  unknown
>("alerts:create");

export const readAlertRef = makeFunctionReference<
  "mutation",
  { id: string },
  unknown
>("alerts:read");

export const updateAlertRef = makeFunctionReference<
  "mutation",
  { id: string; title?: string; body?: string; categoryId?: string | null },
  unknown
>("alerts:update");

export const listGroupsRef = makeFunctionReference<
  "query",
  Record<string, never>,
  {
    groups: GroupItem[];
    me?: { id: string; name?: string; email?: string } | null;
  }
>("groups:list");

export const createGroupRef = makeFunctionReference<
  "mutation",
  { name: string; icon?: string; color?: string },
  { id: string }
>("groups:create");

export const renameGroupRef = makeFunctionReference<
  "mutation",
  { id: string; name?: string; icon?: string; color?: string },
  GroupItem
>("groups:rename");

export const removeGroupRef = makeFunctionReference<
  "mutation",
  { id: string; confirmation: string },
  { success: true; id: string }
>("groups:remove");

export const listInvitesRef = makeFunctionReference<
  "query",
  Record<string, never>,
  { invites: InviteItem[] }
>("invites:list");

export const createInviteRef = makeFunctionReference<
  "mutation",
  { groupId: string; email: string },
  { id: string }
>("invites:create");

export const acceptInviteRef = makeFunctionReference<
  "mutation",
  { inviteId: string },
  unknown
>("invites:accept");

export const declineInviteRef = makeFunctionReference<
  "mutation",
  { inviteId: string },
  unknown
>("invites:decline");

export const markInviteSeenRef = makeFunctionReference<
  "mutation",
  { id: string },
  unknown
>("invites:markSeen");

export const listRoutingsRef = makeFunctionReference<
  "query",
  Record<string, never>,
  { routings: RoutingItem[] }
>("routings:list");

export const createRoutingRef = makeFunctionReference<
  "mutation",
  {
    name: string;
    trigger: "cron";
    cadence: "daily" | "weekly" | "monthly";
    executionKind: "createTask";
    title: string;
  },
  unknown
>("routings:create");

export const setActivityRef = makeFunctionReference<
  "mutation",
  { value: ActivityValue },
  unknown
>("users:setActivityOnTasks");

export const meRef = makeFunctionReference<
  "query",
  Record<string, never>,
  {
    _id: string;
    name?: string;
    email?: string;
    resetMinute?: number | null;
    activityOnTasks?: ActivityValue | null;
  } | null
>("users:me");

export const setResetMinuteRef = makeFunctionReference<
  "mutation",
  { value: number },
  unknown
>("users:setResetMinute");

export const listCategoriesRef = makeFunctionReference<
  "query",
  Record<string, never>,
  CategoryRecord[]
>("categories:list");

export const createCategoryRef = makeFunctionReference<
  "mutation",
  { name: string; icon?: string; color?: string },
  unknown
>("categories:create");

export const listResourcesRef = makeFunctionReference<
  "query",
  Record<string, never>,
  ResourceRecord[]
>("resources:list");

export const createResourceRef = makeFunctionReference<
  "mutation",
  { title: string; quantity: number; unit?: string },
  unknown
>("resources:create");

export const listEventsRef = makeFunctionReference<
  "query",
  Record<string, never>,
  unknown[]
>("events:list");

export const createEventRef = makeFunctionReference<
  "mutation",
  { title: string; kind: string; startsAt: number; endsAt: number },
  unknown
>("events:create");

export const createProgressionRef = makeFunctionReference<
  "mutation",
  { title: string; target: number; unit?: string },
  unknown
>("progressions:create");

export const logProgressionRef = makeFunctionReference<
  "mutation",
  { progressionId: string; amount: number },
  unknown
>("progressions:log");

export const createQuestRef = makeFunctionReference<
  "mutation",
  { title: string },
  unknown
>("quests:create");

export const addQuestStepRef = makeFunctionReference<
  "mutation",
  { questId: string; taskId: string },
  unknown
>("quests:addStep");

export const answerQuestionRef = makeFunctionReference<
  "mutation",
  { questionId: string; optionId: string },
  unknown
>("questions:answer");

/** `board:slice` may carry counts; the Achievements page falls back to zeros. */
export const ZERO_ACHIEVEMENTS: AchievementCounts = {
  completedTasks: 0,
  missedTasks: 0,
  supersededTasks: 0,
  progressionCurrent: 0,
  progressionTarget: 0,
  questsActive: 0,
  questsCompleted: 0,
};
