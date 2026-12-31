import {
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useQuery_experimental } from "convex/react";
import {
  ListChecks,
  MessageCircle,
  Users,
  Shapes,
  Package,
} from "lucide-react";
import { friendlyError, reportError } from "./ErrorReporting";
import { readShellLocation, writeShellLocation } from "./shellLocation";
import {
  acceptInviteRef,
  addQuestStepRef,
  answerQuestionRef,
  boardReadRef,
  boardSliceRef,
  createAlertRef,
  createCategoryRef,
  createEventRef,
  createGroupRef,
  createInviteRef,
  createProgressionRef,
  createQuestRef,
  createResourceRef,
  createRoutingRef,
  createTaskRef,
  declineInviteRef,
  ensureUserRef,
  listAlertsRef,
  listCategoriesRef,
  listEventsRef,
  listGroupsRef,
  listInvitesRef,
  listResourcesRef,
  listRoutingsRef,
  getTaskRef,
  logProgressionRef,
  markInviteSeenRef,
  markSeenRef,
  meRef,
  readAlertRef,
  archiveTaskRef,
  removeGroupRef,
  removeTaskRef,
  renameGroupRef,
  setActivityRef,
  setResetMinuteRef,
  setWaitingRef,
  toggleTaskRef,
  updateAlertRef,
  updateTaskRef,
} from "./homeApi";
import type { AlertItem, BoardSlice, BoardTask } from "./homeTypes";
import { useThemePreference } from "./theme";
import { useOffline, useOnlineMutation } from "./offline";
import { syncAppBadge, useBadgePolicy } from "./appBadge";
import {
  alertToRow,
  chipTab,
  progressionToRow,
  questToRow,
  questionToRow,
  resolvedTimezone,
  taskToRow,
  activityVisible,
  answerableInvites,
  categoryRecord,
  inviteToRow,
} from "./shellFacts";
import {
  type ActivityValue,
  type AlertRecord,
  type CategoryRecord,
  type Chip,
  type Destination,
  type FeedRow,
  type FormKind,
  type GroupItem,
  type InviteItem,
  type MenuPage,
  type ResourceRecord,
  type RoutingItem,
} from "./shellTypes";
import { useSwipeActions } from "./rowSwipe";
import { nextDailyResetAt, observeReset, type ResetWatch } from "./resetCountdown";
import "./styles.css";
import "./shell.css";

export const TIMEZONE = resolvedTimezone();

/**
 * One failed list must not take the shell down. `useQuery` throws; this form
 * keeps the error on the result so the other subscriptions still render.
 */
export function useSubscribed<T>(
  query: Parameters<typeof useQuery_experimental>[0]["query"],
  args: Parameters<typeof useQuery_experimental>[0]["args"],
): { data: T | undefined; error: Error | null } {
  const state = useQuery_experimental({ query, args });
  if (state.status === "success") return { data: state.data as T, error: null };
  if (state.status === "error") return { data: undefined, error: state.error };
  return { data: undefined, error: null };
}

export function emptyBoard(): BoardSlice {
  return { tasks: [], progressions: [], quests: [], alerts: [], questions: [] };
}

/** iOS Safari's toolbars change the visible viewport after load. */
export function useVisibleViewportHeight(): number | null {
  const [height, setHeight] = useState<number | null>(null);

  useEffect(() => {
    const viewport = typeof window === "undefined" ? null : window.visualViewport;
    if (!viewport) return;

    const update = () => setHeight(Math.round(viewport.height));
    update();
    viewport.addEventListener("resize", update);
    viewport.addEventListener("scroll", update);
    return () => {
      viewport.removeEventListener("resize", update);
      viewport.removeEventListener("scroll", update);
    };
  }, []);

  return height;
}

export const DESTINATION_ICONS: Record<Destination, typeof ListChecks> = {
  tasks: ListChecks,
  messages: MessageCircle,
  groups: Users,
  categories: Shapes,
  resources: Package,
};

/** Every detail screen shares the same top line: Back on the left, Edit on the right. */

export function useShellData() {
  const theme = useThemePreference();
  const badgePolicy = useBadgePolicy();
  const swipeActions = useSwipeActions();
  const offline = useOffline();
  const ensureUser = useOnlineMutation(ensureUserRef);
  const sliceBoard = useOnlineMutation(boardSliceRef);
  const markSeen = useOnlineMutation(markSeenRef);
  const readAlert = useOnlineMutation(readAlertRef);
  const toggleTask = useOnlineMutation(toggleTaskRef);
  const setWaiting = useOnlineMutation(setWaitingRef);
  const acceptInvite = useOnlineMutation(acceptInviteRef);
  const declineInviteMutation = useOnlineMutation(declineInviteRef);
  const markInviteSeen = useOnlineMutation(markInviteSeenRef);
  const createTask = useOnlineMutation(createTaskRef);
  const createEvent = useOnlineMutation(createEventRef);
  const updateTask = useOnlineMutation(updateTaskRef);
  const createAlert = useOnlineMutation(createAlertRef);
  const updateAlert = useOnlineMutation(updateAlertRef);
  const createGroup = useOnlineMutation(createGroupRef);
  const createInvite = useOnlineMutation(createInviteRef);
  const createCategory = useOnlineMutation(createCategoryRef);
  const createResource = useOnlineMutation(createResourceRef);
  const createRouting = useOnlineMutation(createRoutingRef);
  const saveActivity = useOnlineMutation(setActivityRef);
  const saveResetMinute = useOnlineMutation(setResetMinuteRef);
  const removeTask = useOnlineMutation(removeTaskRef);
  const archiveTask = useOnlineMutation(archiveTaskRef);
  const createProgression = useOnlineMutation(createProgressionRef);
  const logProgression = useOnlineMutation(logProgressionRef);
  const createQuest = useOnlineMutation(createQuestRef);
  const addQuestStep = useOnlineMutation(addQuestStepRef);
  const answerQuestion = useOnlineMutation(answerQuestionRef);
  const renameGroup = useOnlineMutation(renameGroupRef);
  const removeGroup = useOnlineMutation(removeGroupRef);

  const initialLocation = useMemo(
    () => readShellLocation(typeof window === "undefined" ? "" : window.location.search),
    [],
  );

  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activity, setActivity] = useState<ActivityValue>("others");
  const [activityKnown, setActivityKnown] = useState(false);
  const [resetMinute, setResetMinute] = useState(0);
  const [resetMinuteKnown, setResetMinuteKnown] = useState(false);

  const [destination, setDestination] = useState<Destination>(initialLocation.destination);
  const [chip, setChip] = useState<Chip>(initialLocation.chip);
  const [groupId, setGroupId] = useState<string | undefined>(initialLocation.groupId);
  const [selectedGroupId, setSelectedGroupId] = useState<string | undefined>(
    initialLocation.selectedGroupId,
  );
  const [selected, setSelected] = useState<FeedRow | null>(null);
  const [editingRow, setEditingRow] = useState<FeedRow | null>(null);
  const [form, setForm] = useState<FormKind | null>(initialLocation.form ?? null);
  const [menuPage, setMenuPage] = useState<MenuPage | null>(initialLocation.menuPage ?? null);
  const [locallySeen, setLocallySeen] = useState<ReadonlySet<string>>(new Set());
  const [confirmDelete, setConfirmDelete] = useState<FeedRow | null>(null);
  const [justDone, setJustDone] = useState<ReadonlySet<string>>(new Set());
  const [burst, setBurst] = useState<{ id: string; xp: number } | null>(null);
  const [undo, setUndo] = useState<{ id: string; title: string } | null>(null);
  const [slide, setSlide] = useState<"left" | "right" | "none">("none");
  const swipe = useRef<{ x: number; y: number } | null>(null);
  const openedFromUrl = useRef(false);
  const [pendingTaskId, setPendingTaskId] = useState<string | undefined>(initialLocation.taskId);
  const [boardSettled, setBoardSettled] = useState(false);
  const visibleViewportHeight = useVisibleViewportHeight();
  const [clock, setClock] = useState(() => Date.now());
  const [revealed, setRevealed] = useState<{ id: string; side: "left" | "right" } | null>(null);

  useEffect(() => {
    const timer = window.setInterval(() => setClock(Date.now()), 60_000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!undo) return;
    const timer = window.setTimeout(() => setUndo(null), 6000);
    return () => window.clearTimeout(timer);
  }, [undo]);

  useEffect(() => {
    setUndo(null);
  }, [destination, menuPage, form]);

  const listArgs = ready ? ({} as const) : "skip";
  const boardSubscription = useSubscribed<BoardSlice | null>(
    boardReadRef,
    ready
      ? {
          tab: chipTab(chip),
          timezone: TIMEZONE,
          ...(groupId ? { groupId } : {}),
        }
      : "skip",
  );
  // A reminder names a task, not a slice. Resolve it by id instead of
  // walking board slices, whose snapshots can predate the ready-time
  // reconcile.
  const reminderTaskSubscription = useSubscribed<BoardTask | null>(
    getTaskRef,
    ready && pendingTaskId ? { id: pendingTaskId } : "skip",
  );
  const alertsSubscription = useSubscribed<AlertItem[]>(listAlertsRef, listArgs);
  const groupsSubscription = useSubscribed<{
    groups: GroupItem[];
    me?: { id?: string; name?: string; email?: string } | null;
  }>(listGroupsRef, listArgs);
  const invitesSubscription = useSubscribed<{ invites: InviteItem[] }>(listInvitesRef, listArgs);
  const categoriesSubscription = useSubscribed<CategoryRecord[]>(listCategoriesRef, listArgs);
  const resourcesSubscription = useSubscribed<ResourceRecord[]>(listResourcesRef, listArgs);
  const routingsSubscription = useSubscribed<{ routings: RoutingItem[] }>(listRoutingsRef, listArgs);
  const meSubscription = useSubscribed<{
    _id: string;
    name?: string;
    email?: string;
    resetMinute?: number | null;
    activityOnTasks?: ActivityValue | null;
  } | null>(meRef, listArgs);
  const eventsSubscription = useSubscribed<
    Array<{ id?: string; _id?: string; title?: string; kind?: string }>
  >(listEventsRef, listArgs);

  const board =
    boardSubscription.error && chip === "events"
      ? emptyBoard()
      : (boardSubscription.data ?? null);
  const alerts = useMemo(
    () =>
      (Array.isArray(alertsSubscription.data) ? alertsSubscription.data : []).map((row) => ({
        ...row,
        origin: row.origin ?? row.authorOrigin ?? null,
      })),
    [alertsSubscription.data],
  );
  const groups = groupsSubscription.data?.groups ?? [];
  const writableGroups = groups.filter(
    (group) =>
      !group.role || group.role === "owner" || group.role === "admin" || group.role === "editor",
  );
  const writableDefaultGroupId =
    (groupId && writableGroups.some((group) => group.id === groupId) ? groupId : undefined) ??
    writableGroups.find((group) => group.isDefault)?.id ??
    writableGroups[0]?.id;
  const invites = invitesSubscription.data?.invites ?? [];
  const categories = useMemo(
    () =>
      Array.isArray(categoriesSubscription.data)
        ? categoriesSubscription.data.map(categoryRecord)
        : [],
    [categoriesSubscription.data],
  );
  const resources = Array.isArray(resourcesSubscription.data) ? resourcesSubscription.data : [];
  const routings = routingsSubscription.data?.routings ?? [];
  const meFromGroups = groupsSubscription.data?.me;
  const meFromUser = meSubscription.data;
  const me = meFromUser
    ? {
        id: String(meFromUser._id),
        name: meFromUser.name,
        email: meFromUser.email,
      }
    : meFromGroups
      ? {
          id: String(meFromGroups.id ?? ""),
          name: meFromGroups.name,
          email: meFromGroups.email,
        }
      : null;
  const events = useMemo(
    () =>
      (Array.isArray(eventsSubscription.data) ? eventsSubscription.data : []).map((row) => ({
        id: String(row.id ?? row._id ?? row.title ?? ""),
        title: row.title ?? "Event",
        kind: row.kind,
      })),
    [eventsSubscription.data],
  );

  const reportedQueryErrors = useRef(new Set<string>());
  useEffect(() => {
    const failures = [
      alertsSubscription.error,
      groupsSubscription.error,
      invitesSubscription.error,
      categoriesSubscription.error,
      resourcesSubscription.error,
      routingsSubscription.error,
    ];
    for (const failure of failures) {
      if (!failure || reportedQueryErrors.current.has(failure.message)) continue;
      reportedQueryErrors.current.add(failure.message);
      reportError(failure, "query");
    }
    if (boardSubscription.error && chip !== "events") {
      setError(friendlyError(boardSubscription.error, "Could not load the board"));
    }
  }, [
    alertsSubscription.error,
    boardSubscription.error,
    categoriesSubscription.error,
    chip,
    groupsSubscription.error,
    invitesSubscription.error,
    resourcesSubscription.error,
    routingsSubscription.error,
  ]);

  useEffect(() => {
    const value = meSubscription.data?.activityOnTasks;
    if (value === "others" || value === "all" || value === "none") {
      setActivity(value);
      setActivityKnown(true);
    }
    if (meSubscription.data) {
      setResetMinute(
        typeof meSubscription.data.resetMinute === "number" ? meSubscription.data.resetMinute : 0,
      );
      setResetMinuteKnown(true);
    }
  }, [meSubscription.data]);

  useEffect(() => {
    let cancelled = false;
    ensureUser({})
      .then(() => {
        if (!cancelled) setReady(true);
      })
      .catch((caught: unknown) => {
        if (!cancelled) setError(friendlyError(caught, "Could not sign in"));
      });
    return () => {
      cancelled = true;
    };
  }, [ensureUser]);

  // Reconcile writes. A subscription cannot do this, so it runs once when the
  // shell is ready rather than on every chip change or remote update.
  const refreshBoard = useRef(sliceBoard);
  refreshBoard.current = sliceBoard;
  const refreshArgs = useRef({ chip, groupId });
  refreshArgs.current = { chip, groupId };
  const slicedAt = useRef<number | null>(null);
  useEffect(() => {
    if (!ready) return;
    const { chip: currentChip, groupId: currentGroup } = refreshArgs.current;
    let cancelled = false;
    slicedAt.current = Date.now();
    void refreshBoard
      .current({
        tab: chipTab(currentChip),
        timezone: TIMEZONE,
        ...(currentGroup ? { groupId: currentGroup } : {}),
      })
      .catch((caught: unknown) => {
        if (cancelled || currentChip === "events") return;
        setError(friendlyError(caught, "Could not refresh the board"));
      })
      .finally(() => {
        if (!cancelled) setBoardSettled(true);
      });
    return () => {
      cancelled = true;
    };
  }, [ready]);

  // A subscribed query does not re-run because the clock moved. When the reset
  // time passes, reconcile again so done flags and overdue policies catch up.
  // The baseline waits for the saved reset minute and uses the wall clock, not
  // the minute-old `clock` state, so loading the profile is not a reset.
  const resetWatch = useRef<ResetWatch>({ period: null, resetMinute: null });
  useEffect(() => {
    if (!ready) return;
    const next = observeReset(
      resetWatch.current,
      Date.now(),
      resetMinute,
      resetMinuteKnown,
      slicedAt.current,
    );
    resetWatch.current = next.watch;
    if (!next.rolled) return;
    setJustDone(new Set());
    setUndo(null);
    const { chip: currentChip, groupId: currentGroup } = refreshArgs.current;
    void refreshBoard.current({
      tab: chipTab(currentChip),
      timezone: TIMEZONE,
      ...(currentGroup ? { groupId: currentGroup } : {}),
    }).catch((caught: unknown) => {
      if (currentChip === "events") return;
      setError(friendlyError(caught, "Could not refresh the board"));
    });
  }, [ready, resetMinute, resetMinuteKnown, clock]);

  useEffect(() => {
    if (!ready) return;
    const delay = Math.max(500, nextDailyResetAt(Date.now(), resetMinute) - Date.now() + 250);
    const timer = window.setTimeout(() => setClock(Date.now()), delay);
    return () => window.clearTimeout(timer);
  }, [ready, resetMinute, clock]);

  const messageAlerts = useMemo(() => {
    const byId = new Map<string, AlertRecord>();
    for (const alert of board?.alerts ?? []) byId.set(alert.id, alert);
    for (const alert of alerts) byId.set(alert.id, alert);
    return [...byId.values()];
  }, [alerts, board?.alerts]);

  const messageCount = useMemo(
    () =>
      messageAlerts.filter((alert) => {
        const row = alertToRow(alert, board?.defaultGroupId);
        return row.isNew && !locallySeen.has(row.id);
      }).length,
    [board?.defaultGroupId, locallySeen, messageAlerts],
  );

  const taskCount = useMemo(() => {
    const unseen = board?.unseen;
    if (!unseen) return 0;
    const total = (["tasks", "daily", "weekly", "monthly", "events"] as const).reduce(
      (sum, tab) => sum + (unseen[tab] ?? 0),
      0,
    );
    const opened = [...locallySeen].filter((id) => id.startsWith("task:")).length;
    return Math.max(0, total - opened);
  }, [board?.unseen, locallySeen]);

  const destinationCounts: Partial<Record<Destination, number>> = {
    messages: messageCount,
    tasks: taskCount,
  };

  useEffect(() => {
    void syncAppBadge({ tasks: taskCount, messages: messageCount }, badgePolicy.policy);
  }, [badgePolicy.policy, messageCount, taskCount]);

  // Invites to groups the viewer is not in yet are theirs to answer.
  const incomingInvites = useMemo(
    () => answerableInvites(invites, groups),
    [groups, invites],
  );

  const rows = useMemo(() => {
    if (destination === "messages") {
      return messageAlerts.map((alert) => alertToRow(alert, board?.defaultGroupId));
    }
    if (destination !== "tasks") return [];
    const mixed: FeedRow[] = [
      ...(board?.tasks ?? []).map((task) =>
        taskToRow(task, locallySeen, Date.now(), board?.defaultGroupId),
      ),
      ...(board?.questions ?? []).map(questionToRow),
      ...incomingInvites.map((invite) => inviteToRow(invite, groups)),
      ...(board?.progressions ?? []).map(progressionToRow),
      ...(board?.quests ?? []).map(questToRow),
      ...(activityKnown && !(boardSubscription.error && chip === "events")
        ? (() => {
            const byId = new Map<string, AlertRecord>();
            for (const alert of board?.alerts ?? []) byId.set(alert.id, alert);
            for (const alert of alerts) {
              const fromBoard = byId.get(alert.id);
              byId.set(alert.id, {
                ...alert,
                categoryId: alert.categoryId ?? fromBoard?.categoryId,
                categoryIcon: alert.categoryIcon ?? fromBoard?.categoryIcon,
                categoryColor: alert.categoryColor ?? fromBoard?.categoryColor,
              });
            }
            return [...byId.values()]
              .filter((alert) => alert.kind === "activity")
              .filter((alert) => !groupId || String(alert.groupId ?? "") === String(groupId))
              .map((alert) => alertToRow(alert, board?.defaultGroupId));
          })()
        : []),
    ];
    return mixed.filter((row) => {
      if (!activityVisible(row, activity)) return false;
      // Quests are one-shot. A daily, weekly, monthly, or interval task stays on its own tab.
      if (chip === "all" && row.type === "task" && row.routineKind && row.routineKind !== "none") {
        return false;
      }
      return true;
    });
  }, [
    activity,
    activityKnown,
    alerts,
    board,
    boardSubscription.error,
    chip,
    destination,
    groupId,
    groups,
    incomingInvites,
    locallySeen,
    messageAlerts,
  ]);

  useEffect(() => {
    writeShellLocation({
      destination,
      chip,
      groupId,
      selectedGroupId,
      menuPage: menuPage ?? undefined,
      selectedId: selected?.id,
      form: form ?? undefined,
      taskId: pendingTaskId,
    });
  }, [destination, chip, groupId, selectedGroupId, menuPage, selected?.id, form, pendingTaskId]);

  const selectedGroup = groups.find((group) => group.id === selectedGroupId);
  const filterGroup = groups.find((group) => group.id === groupId);
  const pendingInvitesByGroup = useMemo(() => {
    const map = new Map<string, InviteItem[]>();
    for (const invite of invites) {
      if (invite.status && invite.status !== "pending") continue;
      const list = map.get(invite.groupId) ?? [];
      list.push(invite);
      map.set(invite.groupId, list);
    }
    return map;
  }, [invites]);
  const selectedInvites = selectedGroup ? pendingInvitesByGroup.get(selectedGroup.id) ?? [] : [];
  return {
    theme,
    badgePolicy,
    swipeActions,
    offline,
    ensureUser,
    sliceBoard,
    markSeen,
    readAlert,
    toggleTask,
    setWaiting,
    acceptInvite,
    declineInviteMutation,
    markInviteSeen,
    createTask,
    createEvent,
    updateTask,
    createAlert,
    updateAlert,
    createGroup,
    createInvite,
    createCategory,
    createResource,
    createRouting,
    saveActivity,
    saveResetMinute,
    removeTask,
    archiveTask,
    createProgression,
    logProgression,
    createQuest,
    addQuestStep,
    answerQuestion,
    renameGroup,
    removeGroup,
    initialLocation,
    ready,
    setReady,
    error,
    setError,
    activity,
    setActivity,
    activityKnown,
    setActivityKnown,
    resetMinute,
    setResetMinute,
    resetMinuteKnown,
    setResetMinuteKnown,
    destination,
    setDestination,
    chip,
    setChip,
    groupId,
    setGroupId,
    selectedGroupId,
    setSelectedGroupId,
    selected,
    setSelected,
    editingRow,
    setEditingRow,
    form,
    setForm,
    menuPage,
    setMenuPage,
    locallySeen,
    setLocallySeen,
    confirmDelete,
    setConfirmDelete,
    justDone,
    setJustDone,
    burst,
    setBurst,
    undo,
    setUndo,
    slide,
    setSlide,
    swipe,
    openedFromUrl,
    pendingTaskId,
    setPendingTaskId,
    boardSettled,
    setBoardSettled,
    visibleViewportHeight,
    clock,
    setClock,
    revealed,
    setRevealed,
    listArgs,
    boardSubscription,
    reminderTaskSubscription,
    alertsSubscription,
    groupsSubscription,
    invitesSubscription,
    categoriesSubscription,
    resourcesSubscription,
    routingsSubscription,
    meSubscription,
    eventsSubscription,
    board,
    alerts,
    groups,
    writableGroups,
    writableDefaultGroupId,
    invites,
    categories,
    resources,
    routings,
    meFromGroups,
    meFromUser,
    me,
    events,
    reportedQueryErrors,
    refreshBoard,
    refreshArgs,
    slicedAt,
    resetWatch,
    messageAlerts,
    messageCount,
    taskCount,
    destinationCounts,
    incomingInvites,
    rows,
    selectedGroup,
    filterGroup,
    pendingInvitesByGroup,
    selectedInvites,
  };
}

export type ShellData = ReturnType<typeof useShellData>;
