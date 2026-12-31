import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from "react";
import {
  calendarKindFromTitle,
  calendarTaskRefusal,
  resolveCalendarKind,
} from "@manager/backend/convex/lib/calendarKind";
import { useQuery_experimental } from "convex/react";
import {
  ArrowLeft,
  Pencil,
  Plus,
  ListChecks,
  MessageCircle,
  Users,
  Shapes,
  Package,
  ChevronDown,
  ChevronRight,
} from "lucide-react";
import { Badge } from "./components/ui/badge";
import { Button } from "./components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "./components/ui/dropdown-menu";
import { ScrollArea } from "./components/ui/scroll-area";
import { Tabs, TabsList, TabsTrigger } from "./components/ui/tabs";
import {
  AppearanceForm,
  type AppearanceDraft,
  DeleteGroupForm,
  InviteForm,
  MessageForm,
  NameForm,
  emptyTaskDraft,
  ProgressionForm,
  ProgressionLogForm,
  QuestStepForm,
  ResourceForm,
  RoutingForm,
  DeleteConfirm,
  TaskForm,
} from "./Forms";
import { MenuButton, type ShellProfile } from "./AppMenu";
import { chipAfterSwipe } from "./chipSwipe";
import { friendlyError, reportError } from "./ErrorReporting";
import { playCompleteSound, triggerFeedback } from "./feedback";
import { nextTaskSlice, readShellLocation, writeShellLocation } from "./shellLocation";
import { MenuPageView, type BuildInfo } from "./MenuPages";
import { SectionMeter } from "./SectionMeter";
import { ProductRow } from "./Row";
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
import type { AlertItem, BoardSlice } from "./homeTypes";
import { resolveLucideIcon } from "./iconCatalog";
import { cn } from "./lib/utils";
import { useThemePreference } from "./theme";
import { OfflineBanner, useOffline, useOnlineMutation } from "./offline";
import { syncAppBadge, useBadgePolicy } from "./appBadge";
import {
  alertToRow,
  chipBadge,
  colorClass,
  chipTab,
  eventSpanFromDraft,
  progressionToRow,
  questToRow,
  questionToRow,
  resolvedTimezone,
  taskPayloadFromForm,
  taskToRow,
  taskUpdatePayloadFromForm,
  activityVisible,
  answerableInvites,
  categoryRecord,
  inviteToRow,
} from "./shellFacts";
import {
  CHIPS,
  DESTINATIONS,
  type ActivityValue,
  type AlertRecord,
  type CategoryRecord,
  type Chip,
  type Destination,
  type FeedRow,
  type FormKind,
  type GroupItem,
  type GroupMemberPreview,
  type InviteItem,
  type MenuPage,
  type ResourceRecord,
  type RoutingItem,
  type TaskFormDraft,
  type UpdateControl,
} from "./shellTypes";
import { swipeOffer, useSwipeActions, type SwipeAction } from "./rowSwipe";
import { nextDailyResetAt, observeReset, resetCountdown, type ResetWatch } from "./resetCountdown";
import { minutesToTimeStr, timestampToCivilDay, timestampToDateTimeLocal } from "./taskFacts";
import "./styles.css";
import "./shell.css";

const TIMEZONE = resolvedTimezone();

/**
 * One failed list must not take the shell down. `useQuery` throws; this form
 * keeps the error on the result so the other subscriptions still render.
 */
function useSubscribed<T>(
  query: Parameters<typeof useQuery_experimental>[0]["query"],
  args: Parameters<typeof useQuery_experimental>[0]["args"],
): { data: T | undefined; error: Error | null } {
  const state = useQuery_experimental({ query, args });
  if (state.status === "success") return { data: state.data as T, error: null };
  if (state.status === "error") return { data: undefined, error: state.error };
  return { data: undefined, error: null };
}

function emptyBoard(): BoardSlice {
  return { tasks: [], progressions: [], quests: [], alerts: [], questions: [] };
}

/** iOS Safari's toolbars change the visible viewport after load. */
function useVisibleViewportHeight(): number | null {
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

const DESTINATION_ICONS: Record<Destination, typeof ListChecks> = {
  tasks: ListChecks,
  messages: MessageCircle,
  groups: Users,
  categories: Shapes,
  resources: Package,
};

/** Every detail screen shares the same top line: Back on the left, Edit on the right. */
function DetailHeader({ onBack, onEdit }: { onBack: () => void; onEdit?: () => void }) {
  return (
    <header className="flex items-center justify-between gap-2">
      <Button type="button" variant="ghost" size="icon" aria-label="Back" onClick={onBack}>
        <ArrowLeft aria-hidden="true" />
      </Button>
      {onEdit ? (
        <Button type="button" variant="ghost" size="icon" aria-label="Edit" onClick={onEdit}>
          <Pencil aria-hidden="true" />
        </Button>
      ) : null}
    </header>
  );
}

function RowDetail({
  row,
  tasks,
  groupName,
  categoryName,
  onBack,
  onEdit,
  onAction,
  onSecondary,
  onAnswer,
  onLog,
  onAddStep,
}: {
  row: FeedRow;
  tasks: ReadonlyArray<{ id: string; title: string }>;
  groupName?: string | null;
  categoryName?: string | null;
  onBack: () => void;
  onEdit?: () => void;
  onAction: () => void;
  onSecondary?: () => void;
  onAnswer?: (optionId: string) => void;
  onLog?: (amount: number) => void;
  onAddStep?: (taskId: string) => void;
}) {
  const specialized = row.type === "question" || row.type === "progression" || row.type === "quest";
  return (
    <section className="nav-clearance flex h-full flex-col gap-4 overflow-y-auto p-4" aria-label="Row detail">
      <DetailHeader onBack={onBack} onEdit={onEdit} />
      <div className="flex items-start gap-2">
        {row.isNew ? <Badge>NEW</Badge> : null}
        <h2 className="text-xl font-semibold">{row.title}</h2>
      </div>
      {row.body ? <p className="text-sm text-muted-foreground">{row.body}</p> : null}
      {row.type === "quest" && row.steps?.length ? (
        <ul className="flex flex-col gap-1 text-sm" aria-label="Quest steps">
          {row.steps.map((step) => (
            <li key={step.id}>{step.title}</li>
          ))}
        </ul>
      ) : null}
      <dl className="flex flex-col gap-2 text-sm">
        {row.type === "task" && groupName ? (
          <div><dt className="inline font-medium">Group: </dt><dd className="inline">{groupName}</dd></div>
        ) : null}
        {row.type === "task" && categoryName ? (
          <div><dt className="inline font-medium">Category: </dt><dd className="inline">{categoryName}</dd></div>
        ) : null}
        {row.progress ? (
          <div><dt className="inline font-medium">Progress: </dt><dd className="inline">{row.progress}</dd></div>
        ) : null}
        {row.dueText ? (
          <div><dt className="inline font-medium">Due: </dt><dd className="inline">{row.dueText}</dd></div>
        ) : null}
        {row.resourceDelta ? (
          <div><dt className="inline font-medium">Resource: </dt><dd className="inline">{row.resourceDelta}</dd></div>
        ) : null}
        {row.groupMark ? (
          <div className="text-muted-foreground">
            <Users className="size-4" aria-hidden="true" />
            <span className="sr-only">Shared group</span>
          </div>
        ) : null}
      </dl>
      <div className="flex flex-col gap-3">
        {row.type === "question" && row.options?.length ? (
          <div className="flex flex-wrap gap-2" aria-label="Answer options">
            {row.options.map((option) => (
              <Button key={option.id} type="button" onClick={() => onAnswer?.(option.id)}>
                {option.label}
              </Button>
            ))}
          </div>
        ) : null}
        {row.type === "progression" && onLog ? <ProgressionLogForm onLog={onLog} /> : null}
        {row.type === "quest" && onAddStep ? <QuestStepForm tasks={tasks} onAdd={onAddStep} /> : null}
        {!specialized && row.action ? (
          <Button type="button" onClick={onAction}>{row.action}</Button>
        ) : null}
        {onSecondary ? (
          <Button type="button" variant="outline" onClick={onSecondary}>
            Decline
          </Button>
        ) : null}
      </div>
    </section>
  );
}

function memberInitials(member: GroupMemberPreview): string {
  const parts = (member.name ?? member.email ?? "?")
    .trim()
    .split(/[\s@._-]+/)
    .filter(Boolean);
  if (!parts.length) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

function AvatarStack({ members }: { members: ReadonlyArray<GroupMemberPreview> }) {
  return (
    <div
      role="img"
      aria-label={`${members.length} member ${members.length === 1 ? "avatar" : "avatars"}`}
      className="flex -space-x-2"
    >
      {members.slice(0, 7).map((member) => (
        <span
          key={member.id}
          title={member.name ?? member.email ?? "Member"}
          className="flex size-7 items-center justify-center rounded-full border-2 border-background bg-muted text-[10px] font-semibold text-muted-foreground"
        >
          {memberInitials(member)}
        </span>
      ))}
    </div>
  );
}

function memberLabel(count: number): string {
  return `${count} ${count === 1 ? "member" : "members"}`;
}

function inviteLabel(count: number): string {
  return `${count} invited`;
}

function GroupRow({
  group,
  selected,
  invitedCount,
  onOpen,
}: {
  group: GroupItem;
  selected: boolean;
  invitedCount: number;
  onOpen: () => void;
}) {
  const Icon = resolveLucideIcon(group.icon);
  const members = group.members ?? [];
  const count = group.memberCount ?? members.length;
  return (
    <li>
      <button
        type="button"
        aria-label={`Open ${group.name}`}
        aria-current={selected ? "true" : undefined}
        onClick={onOpen}
        className={`flex w-full items-center gap-3 rounded-xl border bg-card p-3 text-left shadow-sm transition-colors hover:bg-accent/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
          selected ? "border-primary/50 bg-accent/30" : ""
        }`}
      >
        <span className={`flex size-10 shrink-0 items-center justify-center rounded-lg ${colorClass(group.color)}`}>
          <Icon className="size-5" aria-hidden="true" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-2">
            <span className="truncate font-medium">{group.name}</span>
            {group.isDefault ? <Badge variant="secondary">Default</Badge> : null}
          </span>
          <span className="block truncate text-xs text-muted-foreground">
            {group.isDefault ? "Your private space" : group.role ?? "Member"}
            {!group.isDefault && group.canInvite ? " · can invite" : ""}
          </span>
        </span>
        <span className="flex shrink-0 flex-col items-end gap-1">
          <AvatarStack members={members} />
          <span className="text-xs text-muted-foreground">
            <span>{memberLabel(count)}</span>
            {invitedCount ? <span> · {inviteLabel(invitedCount)}</span> : null}
          </span>
        </span>
        <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
      </button>
    </li>
  );
}

function GroupDetail({
  group,
  invited,
  me,
  onBack,
  onInvite,
  onCreateGroup,
  onEdit,
}: {
  group: GroupItem;
  invited: ReadonlyArray<InviteItem>;
  me?: { id?: string | null; name?: string | null; email?: string | null } | null;
  onBack: () => void;
  onInvite: () => void;
  onCreateGroup: () => void;
  onEdit: () => void;
}) {
  const Icon = resolveLucideIcon(group.icon);
  const viewerEmail = me?.email?.trim().toLowerCase();
  const members = (group.members ?? []).map((member) => {
    const isSelf =
      (Boolean(me?.id) && String(member.id) === String(me?.id)) ||
      (Boolean(viewerEmail) && member.email?.toLowerCase() === viewerEmail);
    if (!isSelf) return member;
    return {
      ...member,
      isSelf: true,
      name: member.name || me?.name || undefined,
      email: member.email || me?.email || undefined,
    };
  });
  const count = group.memberCount ?? members.length;
  const canInvite = Boolean(group.canInvite && !group.isDefault);

  return (
    <section className="nav-clearance flex h-full flex-col gap-4 overflow-y-auto p-4" aria-label="Group detail">
      <DetailHeader onBack={onBack} onEdit={onEdit} />
      <div className="flex items-start gap-3">
        <span className={`flex size-12 shrink-0 items-center justify-center rounded-xl ${colorClass(group.color)}`}>
          <Icon className="size-6" aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h2 className="truncate text-xl font-semibold">{group.name}</h2>
            {group.isDefault ? <Badge variant="secondary">Default</Badge> : null}
          </div>
          <p className="text-sm text-muted-foreground">
            {group.isDefault
              ? "Your personal space. Tasks that have no group live here."
              : "A shared space for people and the items you give them."}
          </p>
        </div>
      </div>

      <div className="rounded-xl border bg-card p-3">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <span className="font-medium">{memberLabel(count)}</span>
            {invited.length ? (
              <span className="text-xs text-muted-foreground">· {inviteLabel(invited.length)}</span>
            ) : null}
          </div>
          <AvatarStack members={members} />
        </div>
        <ul className="mt-3 flex flex-col gap-2" aria-label="Group members">
          {members.length || invited.length ? (
            <>
              {members.map((member) => (
                <li key={member.id} className="flex items-center justify-between gap-3 text-sm">
                  <span className="flex min-w-0 items-center gap-2">
                    <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-muted text-[10px] font-semibold text-muted-foreground">
                      {memberInitials(member)}
                    </span>
                    <span className="min-w-0">
                      <span className="block truncate font-medium">
                        {member.name ?? member.email ?? "Member"}
                        {member.isSelf ? <span className="ml-2 text-xs font-normal text-muted-foreground">You</span> : null}
                      </span>
                      {member.name && member.email ? (
                        <span className="block truncate text-xs text-muted-foreground">{member.email}</span>
                      ) : null}
                    </span>
                  </span>
                  <span className="shrink-0 text-xs capitalize text-muted-foreground">{member.role ?? "member"}</span>
                </li>
              ))}
              {invited.map((invite) => (
                <li key={invite.id} className="flex items-center justify-between gap-3 text-sm">
                  <span className="flex min-w-0 items-center gap-2">
                    <span className="flex size-7 shrink-0 items-center justify-center rounded-full border border-dashed bg-muted text-[10px] font-semibold text-muted-foreground">
                      ···
                    </span>
                    <span className="truncate">{invite.email ?? "Invite"}</span>
                  </span>
                  <span className="shrink-0 text-xs capitalize text-muted-foreground">Invited</span>
                </li>
              ))}
            </>
          ) : (
            <li className="text-sm text-muted-foreground">No members to show yet.</li>
          )}
        </ul>
      </div>

      {canInvite ? (
        <Button type="button" className="self-start" onClick={onInvite}>
          Invite people
        </Button>
      ) : (
        <div className="flex flex-col items-start gap-2 rounded-xl border border-dashed p-3 text-sm text-muted-foreground">
          <p>
            {group.isDefault
              ? `${group.name} is private. Create a group to invite people.`
              : "You can view this group, but only an owner or admin can invite people."}
          </p>
          {group.isDefault ? (
            <Button type="button" variant="outline" onClick={onCreateGroup}>
              Create group
            </Button>
          ) : null}
        </div>
      )}

    </section>
  );
}

/**
 * The signed-in shell shared by the web app and the desktop client.
 * Writes go through makeFunctionReference refs in homeApi.
 */
export function Shell({
  profile,
  onSignOut,
  onManageAccount,
  accountControl,
  buildInfo,
  vapidPublicKey,
  update,
}: {
  profile?: ShellProfile;
  onSignOut?: () => void;
  onManageAccount?: () => void;
  accountControl?: ReactNode;
  buildInfo?: BuildInfo;
  vapidPublicKey?: string;
  update?: UpdateControl;
} = {}) {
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
  const triedTaskSlices = useRef<Chip[]>([]);
  const searchedBeforeSettle = useRef(false);
  const searchSecondPass = useRef(false);
  const [boardSettled, setBoardSettled] = useState(false);
  const [searchPass, setSearchPass] = useState(0);
  const acceptedChip = useRef<Chip | null>(null);
  const acceptedBoard = useRef<BoardSlice | null>(null);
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

  useEffect(() => {
    if (openedFromUrl.current || !board) return;
    const taskId = pendingTaskId;
    if (taskId) {
      // A chip change can leave the previous slice on screen until the new
      // subscription arrives. Do not treat that board as the next slice.
      if (acceptedChip.current !== null && acceptedChip.current !== chip && board === acceptedBoard.current) {
        return;
      }
      acceptedChip.current = chip;
      acceptedBoard.current = board;
      if (!boardSettled) searchedBeforeSettle.current = true;
      const task = board.tasks.find((item) => String(item.id) === taskId);
      if (task) {
        openedFromUrl.current = true;
        setPendingTaskId(undefined);
        if (destination !== "tasks") setDestination("tasks");
        openRow(taskToRow(task, locallySeen, Date.now(), board.defaultGroupId));
        return;
      }
      if (!triedTaskSlices.current.includes(chip)) {
        triedTaskSlices.current = [...triedTaskSlices.current, chip];
      }
      const next = nextTaskSlice(triedTaskSlices.current);
      if (next) {
        if (destination !== "tasks") setDestination("tasks");
        setChip(next);
      } else if (!boardSettled) {
        // The first snapshots can predate the ready-time board reconcile.
        // Wait for it before concluding the task is gone.
      } else if (searchedBeforeSettle.current && !searchSecondPass.current) {
        // Some slices were searched on pre-reconcile snapshots: search once
        // more on the settled board, in case the task appeared on a slice
        // already passed. The stale-slice guard stays armed so the second
        // pass never trusts the previous slice's board.
        searchSecondPass.current = true;
        setSearchPass((pass) => pass + 1);
        triedTaskSlices.current = [];
        if (chip !== initialLocation.chip) setChip(initialLocation.chip);
      } else {
        // No slice contains it (deleted or filtered out). Drop the id and
        // return to the slice the visit started on instead of Monthly.
        setPendingTaskId(undefined);
        if (chip !== initialLocation.chip) setChip(initialLocation.chip);
      }
      return;
    }
    if (!initialLocation.selectedId || destination !== "tasks") return;
    const row = rows.find((item) => item.id === initialLocation.selectedId);
    if (!row) return;
    openedFromUrl.current = true;
    openRow(row);
  }, [board, boardSettled, chip, destination, initialLocation.chip, initialLocation.selectedId, locallySeen, pendingTaskId, rows, searchPass]);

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

  function resetPanes() {
    setSelected(null);
    setEditingRow(null);
    setSelectedGroupId(undefined);
    setForm(null);
    setMenuPage(null);
    setError(null);
    setRevealed(null);
  }

  function openGroup(group: GroupItem) {
    setSelectedGroupId(group.id);
    setSelected(null);
    setEditingRow(null);
    setForm(null);
    setMenuPage(null);
    setError(null);
  }

  function chooseDestination(next: Destination) {
    triggerFeedback("navigation");
    setDestination(next);
    resetPanes();
  }

  function changeFilterGroup(next: string | undefined) {
    setGroupId(next);
    setSelectedGroupId(undefined);
  }

  function chooseChip(next: Chip, direction?: "left" | "right") {
    triggerFeedback("navigation");
    setSlide(direction ?? "none");
    setChip(next);
    setJustDone(new Set());
    setBurst(null);
    resetPanes();
  }

  function onListPointerDown(event: ReactPointerEvent) {
    const target = event.target as HTMLElement | null;
    if (target?.closest("button, a, input, textarea, select")) return;
    swipe.current = { x: event.clientX, y: event.clientY };
  }

  function onListPointerUp(event: ReactPointerEvent) {
    const target = event.target as HTMLElement | null;
    if (target?.closest(".row-swipe-enabled")) {
      swipe.current = null;
      return;
    }
    if (!swipe.current || destination !== "tasks") return;
    const dx = event.clientX - swipe.current.x;
    const dy = event.clientY - swipe.current.y;
    swipe.current = null;
    const next = chipAfterSwipe(chip, dx, dy);
    if (next) chooseChip(next, dx < 0 ? "left" : "right");
  }

  function openMenuPage(page: MenuPage) {
    setMenuPage(page);
    setForm(null);
    setSelected(null);
    setEditingRow(null);
    setSelectedGroupId(undefined);
    setError(null);
  }

  function openForm(next: FormKind) {
    setForm(next);
    setSelected(null);
    setEditingRow(null);
    setMenuPage(null);
    setError(null);
  }

  /** Detail -> Edit keeps the row only long enough to seed the edit form. */
  function openEditor(row: FeedRow) {
    setEditingRow(row);
    setSelected(null);
    setSelectedGroupId(undefined);
    setMenuPage(null);
    setError(null);
    if (row.type === "message") setForm("editMessage");
    else if (row.type === "task") setForm("editTask");
  }

  function closeFormToGroup() {
    setForm(null);
    setEditingRow(null);
    setError(null);
  }

  function openRow(row: FeedRow) {
    const seenRow = row.isNew ? { ...row, isNew: false } : row;
    setSelected(seenRow);
    setSelectedGroupId(undefined);
    setForm(null);
    setMenuPage(null);
    setError(null);

    // An invitation message points at Groups, where it can be answered.
    if (row.url) {
      setDestination("groups");
      setSelected(null);
    }

    // Selection marks a row read immediately. Optimistic local state keeps the
    // NEW badge from reappearing in the detail pane while the mutation runs.
    if (row.isNew && row.taskId && !locallySeen.has(row.id)) {
      setLocallySeen((previous) => new Set(previous).add(row.id));
      triggerFeedback("mark-message-read");
      void markSeen({ id: String(row.taskId) }).catch((caught: unknown) => {
        setLocallySeen((previous) => {
          const next = new Set(previous);
          next.delete(row.id);
          return next;
        });
        setSelected((current) => (current?.id === row.id ? { ...current, isNew: true } : current));
        setError(friendlyError(caught, "Could not mark the task as read"));
      });
    }
    // Every open marks the message read, not only rows that still wear NEW.
    if (row.alertId && !locallySeen.has(row.id)) {
      setLocallySeen((previous) => new Set(previous).add(row.id));
      triggerFeedback("mark-message-read");
      void readAlert({ id: row.alertId }).catch((caught: unknown) => {
        setLocallySeen((previous) => {
          const next = new Set(previous);
          next.delete(row.id);
          return next;
        });
        setSelected((current) => (current?.id === row.id ? { ...current, isNew: true } : current));
        setError(friendlyError(caught, "Could not mark the message as read"));
      });
    }
    if (row.isNew && row.inviteId && !locallySeen.has(row.id)) {
      setLocallySeen((previous) => new Set(previous).add(row.id));
      void markInviteSeen({ id: String(row.inviteId) }).catch((caught: unknown) => {
        setLocallySeen((previous) => {
          const next = new Set(previous);
          next.delete(row.id);
          return next;
        });
        setSelected((current) => (current?.id === row.id ? { ...current, isNew: true } : current));
        setError(friendlyError(caught, "Could not mark the invite as seen"));
      });
    }
  }

  async function submitLog(progressionId: string, amount: number) {
    try {
      triggerFeedback("log-progression");
      await logProgression({ progressionId, amount });
    } catch (caught) {
      setError(friendlyError(caught, "Could not log progress"));
    }
  }

  async function submitAnswer(row: FeedRow, optionId: string) {
    if (!row.questionId) return;
    try {
      triggerFeedback("answer-question");
      await answerQuestion({ questionId: row.questionId, optionId });
      setSelected(null);
    } catch (caught) {
      setError(friendlyError(caught, "Could not answer the question"));
    }
  }

  async function submitQuestStep(questId: string, taskId: string) {
    try {
      triggerFeedback("add-quest-step");
      await addQuestStep({ questId, taskId });
    } catch (caught) {
      setError(friendlyError(caught, "Could not add the quest step"));
    }
  }

  async function rowAction(row: FeedRow) {
    try {
      if (row.type === "question" || row.type === "quest") {
        openRow(row);
        return;
      }
      if (row.type === "task" && row.taskId) {
        const shownDone = Boolean(row.done) || justDone.has(row.id);
        if (row.waiting && !shownDone) {
          triggerFeedback("unblock");
          await setWaiting({ id: String(row.taskId), waiting: false });
          return;
        }
        const completing = !shownDone;
        if (!completing) {
          triggerFeedback("reopen-task");
          setJustDone((previous) => {
            const next = new Set(previous);
            next.delete(row.id);
            return next;
          });
          setUndo(null);
        }
        const tasksOnly = rows.filter((item) => item.type === "task");
        const remaining = tasksOnly.filter((item) => item.id !== row.id && !item.done && !item.waiting);
        const waitingLeft = tasksOnly.filter((item) => item.id !== row.id && item.waiting && !item.done);
        const clears = completing && remaining.length === 0 && waitingLeft.length === 0 && tasksOnly.length > 0;
        await toggleTask({ id: String(row.taskId) });
        if (completing) {
          setBurst({ id: row.id, xp: clears ? 25 : 10 });
          setUndo({ id: String(row.taskId), title: row.title });
          playCompleteSound();
          triggerFeedback(clears ? "section-clear" : "complete-task");
          window.setTimeout(() => setBurst(null), 900);
        }
        setJustDone(new Set());
      } else if (row.type === "invite" && row.inviteId) {
        await respondToInvite(String(row.inviteId), true);
      } else if (row.type === "progression" && row.progressionId) {
        await submitLog(row.progressionId, 1);
      } else {
        setError(`${row.action ?? "That action"} is not available.`);
      }
    } catch (caught) {
      setError(friendlyError(caught, `Could not ${row.action?.toLowerCase() ?? "act"}`));
    }
  }

  async function runSwipe(row: FeedRow, action: SwipeAction) {
    setRevealed(null);
    if (action === "delete") {
      if (row.type === "task" && row.taskId) setConfirmDelete(row);
      return;
    }
    if (action === "edit") {
      if (row.type === "task" || row.type === "message") openEditor(row);
      return;
    }
    if (action === "complete") {
      await rowAction(row);
      return;
    }
    if (action === "waiting" && row.taskId) {
      try {
        if (row.waiting) {
          triggerFeedback("unblock");
          await setWaiting({ id: String(row.taskId), waiting: false });
        } else {
          triggerFeedback("navigation");
          await setWaiting({ id: String(row.taskId), waiting: true, reason: "Waiting" });
        }
      } catch (caught) {
        setError(friendlyError(caught, "Could not update waiting"));
      }
      return;
    }
    if (action === "archive" && row.taskId) {
      try {
        triggerFeedback("navigation");
        await archiveTask({ id: String(row.taskId) });
        setSelected((current) => (current?.id === row.id ? null : current));
      } catch (caught) {
        setError(friendlyError(caught, "Could not archive the task"));
      }
    }
  }

  async function respondToInvite(inviteId: string, accepted: boolean) {
    try {
      if (accepted) await acceptInvite({ inviteId });
      else await declineInviteMutation({ inviteId });
      setSelected(null);
    } catch (caught) {
      setError(
        friendlyError(
          caught,
          accepted ? "Could not accept the invite" : "Could not decline the invite",
        ),
      );
    }
  }

  async function declineInvite(row: FeedRow) {
    if (!row.inviteId) return;
    await respondToInvite(String(row.inviteId), false);
  }

  async function saveCalendarEvent(draft: TaskFormDraft, taskId?: string) {
    const kind = resolveCalendarKind(draft);
    if (!kind) return;
    const span = eventSpanFromDraft(draft);
    if (span.endsAt < span.startsAt) {
      setError("The event has to end after it starts.");
      return;
    }
    const title = draft.title.trim();
    try {
      triggerFeedback(taskId ? "navigation" : "create-task");
      await createEvent({
        title,
        kind,
        startsAt: span.startsAt,
        endsAt: span.endsAt,
      });
    } catch (caught) {
      setError(friendlyError(caught, "Could not add the calendar event"));
      return;
    }
    if (taskId) {
      try {
        await removeTask({ id: taskId });
      } catch (caught) {
        setError(friendlyError(caught, "Saved on the calendar, but the task is still open."));
        return;
      }
    }
    setForm(null);
    setEditingRow(null);
    setSelected(null);
    openMenuPage("manage");
  }

  async function submitTask(draft: TaskFormDraft) {
    if (resolveCalendarKind(draft)) {
      await saveCalendarEvent(draft);
      return;
    }
    try {
      triggerFeedback("create-task");
      await createTask(taskPayloadFromForm(draft, TIMEZONE));
      setForm(null);
    } catch (caught) {
      setError(friendlyError(caught, "Could not create the task"));
    }
  }

  function taskDraftFromRow(row: FeedRow): TaskFormDraft {
    const task = board?.tasks.find((item) => String(item.id) === String(row.taskId));
    const kind = task?.routineKind;
    const routine: TaskFormDraft["routine"] =
      kind === "daily" || kind === "weekly" || kind === "monthly" || kind === "interval"
        ? kind
        : "none";
    const plannedStart =
      task?.plannedOn != null && task.plannedTime != null
        ? task.plannedOn + task.plannedTime * 60_000
        : null;
    return {
      title: row.title,
      itemKind: calendarKindFromTitle(row.title) ?? "task",
      groupId: (task?.groupId ?? row.groupId) || undefined,
      startsAt: timestampToDateTimeLocal(plannedStart ?? task?.remindAt ?? null),
      endsAt: "",
      categoryId: (task?.categoryId ?? row.categoryId) || undefined,
      notes: row.body ?? task?.notes ?? "",
      location: task?.location ?? "",
      deadline: timestampToDateTimeLocal(task?.deadlineAt ?? null),
      priority: task?.priority ?? "normal",
      plannedDay: timestampToCivilDay(task?.plannedOn ?? task?.dueAt ?? null),
      routine,
      every: task?.intervalEvery ?? 2,
      everyUnit: task?.intervalUnit === "days" ? "days" : "weeks",
      waiting: Boolean(task?.waiting ?? row.waiting),
      waitingReason: task?.waitingReason ?? row.waitingReason ?? "",
      remindAt: routine === "none" ? timestampToDateTimeLocal(task?.remindAt ?? null) : "",
      remindTime: routine === "none" ? "" : minutesToTimeStr(task?.remindMinutes ?? null),
    };
  }

  async function submitTaskEdit(draft: TaskFormDraft) {
    const row = editingRow;
    if (!row?.taskId) return;
    if (resolveCalendarKind(draft)) {
      await saveCalendarEvent(draft, String(row.taskId));
      return;
    }
    try {
      triggerFeedback("navigation");
      await updateTask(taskUpdatePayloadFromForm(String(row.taskId), draft));
      setForm(null);
      setEditingRow(null);
    } catch (caught) {
      setError(friendlyError(caught, "Could not update the task"));
    }
  }

  async function submitMessage(title: string, body: string, categoryId: string | null) {
    try {
      await createAlert({
        title,
        ...(body ? { body } : {}),
        ...(categoryId ? { categoryId } : {}),
      });
      setForm(null);
    } catch (caught) {
      setError(friendlyError(caught, "Could not send the message"));
    }
  }

  async function submitMessageEdit(title: string, body: string, categoryId: string | null) {
    const row = editingRow;
    if (!row?.alertId) return;
    try {
      await updateAlert({ id: row.alertId, title, body, categoryId });
      setForm(null);
      setEditingRow(null);
    } catch (caught) {
      setError(friendlyError(caught, "Could not update the message"));
    }
  }

  async function submitGroup(name: string, appearance: AppearanceDraft) {
    try {
      await createGroup({
        name,
        ...(appearance.icon ? { icon: appearance.icon } : {}),
        ...(appearance.color ? { color: appearance.color } : {}),
      });
      setForm(null);
    } catch (caught) {
      setError(friendlyError(caught, "Could not create the group"));
    }
  }

  async function submitGroupEdit(name: string, appearance: AppearanceDraft) {
    const group = groups.find((item) => item.id === selectedGroupId);
    if (!group) {
      setError("Open a group before editing it.");
      return;
    }
    const canManage = group.canManage ?? (group.role === "owner" || group.role === "admin");
    if (!canManage) {
      setError("You don’t have permission to manage this group.");
      return;
    }
    try {
      await renameGroup({
        id: group.id,
        name,
        ...(appearance.icon ? { icon: appearance.icon } : {}),
        ...(appearance.color ? { color: appearance.color } : {}),
      });
      closeFormToGroup();
    } catch (caught) {
      setError(friendlyError(caught, "Could not update the group"));
    }
  }

  async function submitGroupDelete(confirmation: string) {
    const group = groups.find((item) => item.id === selectedGroupId);
    if (!group) {
      setError("Open a group before deleting it.");
      return;
    }
    const canManage = group.canManage ?? (group.role === "owner" || group.role === "admin");
    if (!canManage) {
      setError("You don’t have permission to manage this group.");
      return;
    }
    if (group.isDefault) {
      setError("Your Personal group cannot be deleted.");
      return;
    }
    if (confirmation !== "DELETE") {
      setError("Type DELETE to confirm.");
      return;
    }
    try {
      await removeGroup({ id: group.id, confirmation });
      setSelectedGroupId(undefined);
      closeFormToGroup();
    } catch (caught) {
      setError(friendlyError(caught, "Could not delete the group"));
    }
  }

  async function submitInvite(email: string) {
    const group = groups.find((item) => item.id === selectedGroupId);
    if (!group) {
      setError("Open a group before sending an invite.");
      return;
    }
    if (group.isDefault) {
      setError("Your Personal group is private. Create a group to invite people.");
      return;
    }
    if (!group.canInvite) {
      setError("You don’t have permission to invite people to this group.");
      return;
    }
    try {
      await createInvite({ groupId: group.id, email });
      setForm(null);
    } catch (caught) {
      setError(friendlyError(caught, "Could not send the invite"));
    }
  }

  async function submitCategory(name: string, appearance: AppearanceDraft) {
    try {
      await createCategory({
        name,
        ...(appearance.icon ? { icon: appearance.icon } : {}),
        ...(appearance.color ? { color: appearance.color } : {}),
      });
      setForm(null);
    } catch (caught) {
      setError(friendlyError(caught, "Could not create the category"));
    }
  }

  async function submitResource(title: string, quantity: number) {
    try {
      await createResource({ title, quantity });
      setForm(null);
    } catch (caught) {
      setError(friendlyError(caught, "Could not create the resource"));
    }
  }

  async function submitQuest(title: string) {
    try {
      await createQuest({ title });
      setForm(null);
    } catch (caught) {
      setError(friendlyError(caught, "Could not create the quest"));
    }
  }

  async function submitProgression(title: string, target: number, unit: string) {
    try {
      await createProgression(unit ? { title, target, unit } : { title, target });
      setForm(null);
    } catch (caught) {
      setError(friendlyError(caught, "Could not create the progression"));
    }
  }

  async function submitRouting(name: string, cadence: "daily" | "weekly" | "monthly", title: string) {
    const kind = calendarKindFromTitle(title);
    if (kind) {
      setError(calendarTaskRefusal(kind));
      return;
    }
    try {
      await createRouting({
        name,
        trigger: "cron",
        cadence,
        executionKind: "createTask",
        title,
      });
    } catch (caught) {
      setError(friendlyError(caught, "Could not create the routing"));
    }
  }

  async function changeActivity(value: ActivityValue) {
    try {
      await saveActivity({ value });
      setActivity(value);
      setActivityKnown(true);
    } catch (caught) {
      setError(friendlyError(caught, "Could not save the activity setting"));
    }
  }

  async function changeResetMinute(value: number) {
    try {
      await saveResetMinute({ value });
      setResetMinute(value);
    } catch (caught) {
      setError(friendlyError(caught, "Could not save the reset time"));
    }
  }

  async function deleteSelectedTask() {
    const row = confirmDelete;
    if (!row?.taskId) return;
    setConfirmDelete(null);
    try {
      await removeTask({ id: String(row.taskId) });
      setSelected(null);
    } catch (caught) {
      setError(friendlyError(caught, "Could not delete the task"));
    }
  }

  const createByDestination: Record<Destination, { form: FormKind; label: string }> = {
    tasks: { form: "task", label: "Create task" },
    messages: { form: "message", label: "Compose message" },
    groups: { form: "group", label: "Create group" },
    categories: { form: "category", label: "Create category" },
    resources: { form: "resource", label: "Create resource" },
  };

  function renderForm(kind: FormKind): ReactNode {
    switch (kind) {
      case "task":
        return (
          <TaskForm
            categories={categories}
            categoriesReady={categoriesSubscription.data !== undefined}
            groups={writableGroups}
            defaultGroupId={writableDefaultGroupId}
            onSubmit={(draft) => void submitTask(draft)}
            onCancel={resetPanes}
            error={error}
          />
        );
      case "editTask":
        return (
          <TaskForm
            editing
            categories={categories}
            categoriesReady={categoriesSubscription.data !== undefined}
            groups={
              editingRow?.groupId && !writableGroups.some((group) => group.id === editingRow.groupId)
                ? [
                    ...writableGroups,
                    ...groups.filter((group) => group.id === editingRow.groupId),
                  ]
                : writableGroups
            }
            defaultGroupId={writableDefaultGroupId}
            initialDraft={editingRow ? taskDraftFromRow(editingRow) : emptyTaskDraft()}
            onSubmit={(draft) => void submitTaskEdit(draft)}
            onCancel={resetPanes}
            onDelete={editingRow ? () => setConfirmDelete(editingRow) : undefined}
            error={error}
          />
        );
      case "message":
        return (
          <MessageForm
            categories={categories}
            onSubmit={(title, body, categoryId) => void submitMessage(title, body, categoryId)}
            onCancel={resetPanes}
            error={error}
          />
        );
      case "editMessage":
        return (
          <MessageForm
            editing
            categories={categories}
            initialTitle={editingRow?.title ?? ""}
            initialBody={editingRow?.body ?? ""}
            initialCategoryId={editingRow?.categoryId}
            onSubmit={(title, body, categoryId) => void submitMessageEdit(title, body, categoryId)}
            onCancel={resetPanes}
            error={error}
          />
        );
      case "group":
        return <AppearanceForm title="New group" label="Name" buttonLabel="Create group" onSubmit={(value, appearance) => void submitGroup(value, appearance)} onCancel={closeFormToGroup} error={error} />;
      case "editGroup":
        return <AppearanceForm
          title="Edit group"
          label="Name"
          buttonLabel="Save group"
          initialValue={selectedGroup?.name ?? ""}
          initialIcon={selectedGroup?.icon}
          initialColor={selectedGroup?.color}
          onSubmit={(value, appearance) => void submitGroupEdit(value, appearance)}
          onCancel={closeFormToGroup}
          onDelete={
            selectedGroup && !selectedGroup.isDefault ? () => openForm("deleteGroup") : undefined
          }
          error={error}
        />;
      case "deleteGroup":
        return <DeleteGroupForm groupName={selectedGroup?.name} onSubmit={(confirmation) => void submitGroupDelete(confirmation)} onCancel={closeFormToGroup} error={error} />;
      case "invite":
        return <InviteForm groupName={selectedGroup?.name} onSubmit={(email) => void submitInvite(email)} onCancel={closeFormToGroup} error={error} />;
      case "category":
        return <AppearanceForm title="New category" label="Name" buttonLabel="Create category" onSubmit={(value, appearance) => void submitCategory(value, appearance)} onCancel={resetPanes} error={error} />;
      case "resource":
        return <ResourceForm onSubmit={(title, quantity) => void submitResource(title, quantity)} onCancel={resetPanes} error={error} />;
      case "routing":
        return <RoutingForm onSubmit={(name, cadence, title) => void submitRouting(name, cadence, title)} onCancel={resetPanes} error={error} />;
      case "quest":
        return <NameForm title="New quest" label="Title" buttonLabel="Create quest" onSubmit={(value) => void submitQuest(value)} onCancel={resetPanes} error={error} />;
      case "progression":
        return <ProgressionForm onSubmit={(title, target, unit) => void submitProgression(title, target, unit)} onCancel={resetPanes} error={error} />;
    }
  }

  function renderList() {
    if (destination === "groups") {
      return (
        <div className="flex flex-col gap-4 p-4">
          <div>
            <h2 className="text-lg font-semibold">Groups</h2>
            <p className="text-sm text-muted-foreground">
              Groups hold the people and items you share.
            </p>
          </div>
          {incomingInvites.length > 0 ? (
            <section aria-label="Group invitations" role="region" className="flex flex-col gap-2">
              <h3 className="text-sm font-semibold">Invitations for you</h3>
              <ul className="flex flex-col gap-2 text-sm">
                {incomingInvites.map((invite) => (
                  <li
                    key={invite.id}
                    className="flex items-center justify-between gap-3 rounded-xl border bg-card px-3 py-2"
                  >
                    <span className="min-w-0">
                      <span className="font-medium">{invite.groupName ?? "A group"}</span>
                      <span className="text-muted-foreground"> · Invitation pending</span>
                    </span>
                    <span className="flex shrink-0 gap-2">
                      <Button
                        type="button"
                        size="sm"
                        onClick={() => void respondToInvite(invite.id, true)}
                      >
                        Accept
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => void respondToInvite(invite.id, false)}
                      >
                        Decline
                      </Button>
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
          <ul className="flex flex-col gap-2 text-sm" aria-label="Groups">
            {groups.length ? (
              groups.map((group) => (
                <GroupRow
                  key={group.id}
                  group={group}
                  selected={selectedGroupId === group.id}
                  invitedCount={(pendingInvitesByGroup.get(group.id) ?? []).length}
                  onOpen={() => openGroup(group)}
                />
              ))
            ) : (
              <li className="rounded-xl border border-dashed p-4 text-sm text-muted-foreground">
                No groups yet. Create one to invite people.
              </li>
            )}
          </ul>
        </div>
      );
    }

    if (destination === "categories") {
      return (
        <div className="flex flex-col gap-3 p-4">
          <Button type="button" className="self-start" onClick={() => openForm("category")}>
            Create category
          </Button>
          <ul className="flex flex-col gap-2 text-sm">
            {categories.map((category) => {
              const Icon = resolveLucideIcon(category.icon);
              return (
                <li key={category.id} className="flex items-center gap-2 rounded-xl border bg-card px-3 py-2">
                  <span className={`flex size-7 items-center justify-center rounded-md ${colorClass(category.color)}`}>
                    <Icon className="size-4" aria-hidden="true" />
                  </span>
                  <span className="font-medium">{category.name ?? category.title}</span>
                </li>
              );
            })}
          </ul>
        </div>
      );
    }

    if (destination === "resources") {
      return (
        <div className="flex flex-col gap-3 p-4">
          <Button type="button" className="self-start" onClick={() => openForm("resource")}>
            Create resource
          </Button>
          <ul className="flex flex-col gap-2 text-sm">
            {resources.map((resource) => (
              <li key={resource.id} className="flex items-center justify-between rounded-md border bg-card px-3 py-2">
                <span className="font-medium">{resource.title}</span>
                <span className="text-muted-foreground">
                  {resource.quantity ?? 0}
                  {resource.unit ? ` ${resource.unit}` : ""}
                </span>
              </li>
            ))}
          </ul>
        </div>
      );
    }

    return (
      <div className="flex flex-col gap-3 p-3">
        {destination === "tasks" ? (
          <SectionMeter
            rows={rows.map((row) => (justDone.has(row.id) ? { ...row, done: true, waiting: false } : row))}
            resetText={resetCountdown(chip, clock, resetMinute)}
          />
        ) : null}
        {rows.length ? (
          <ul className="flex flex-col gap-2">
            {rows.map((row) => {
              const shown = justDone.has(row.id) ? { ...row, done: true, waiting: false, action: null } : row;
              return (
              <ProductRow
                key={row.id}
                  row={shown}
                  selected={selected?.id === row.id}
                  celebrating={burst?.id === row.id}
                  swipe={swipeOffer(shown, swipeActions)}
                  revealed={revealed?.id === row.id ? revealed.side : null}
                  onReveal={(side) => setRevealed(side ? { id: row.id, side } : null)}
                  onSwipeAction={(action) => void runSwipe(shown, action)}
                  onOpen={() => openRow(row)}
                  onAction={() => void rowAction(shown)}
                  onSecondary={row.type === "invite" ? () => void declineInvite(row) : undefined}
                />
              );
            })}
          </ul>
        ) : (
          <p className="p-3 text-sm text-muted-foreground">Nothing here yet.</p>
        )}
      </div>
    );
  }

  const pane = form || menuPage || selected || selectedGroup ? "detail" : "list";
  const shellStyle = visibleViewportHeight
    ? ({ "--shell-height": `${visibleViewportHeight}px` } as CSSProperties)
    : undefined;

  return (
    <>
      <OfflineBanner offline={offline} />
      <div
        className="shell-frame bg-background text-foreground"
        data-offline={offline}
        style={shellStyle}
      >
      <aside className="sidebar hidden lg:flex lg:flex-col" aria-label="Primary navigation">
        <nav className="flex flex-col gap-1 px-2 pt-3" aria-label="Destinations">
          {DESTINATIONS.map((item) => {
            const Icon = DESTINATION_ICONS[item.id];
            const count = destinationCounts[item.id] ?? 0;
            return (
              <Button
                key={item.id}
                type="button"
                variant={destination === item.id ? "secondary" : "ghost"}
                className="justify-start"
                aria-label={count > 0 ? `${item.label}, ${count} new` : item.label}
                aria-current={destination === item.id ? "page" : undefined}
                onClick={() => chooseDestination(item.id)}
              >
                <Icon aria-hidden="true" />
                {item.label}
                {count > 0 ? <Badge variant="secondary" className="ml-auto">{count}</Badge> : null}
              </Button>
            );
          })}
        </nav>
        <div className="mt-auto flex justify-center border-t p-3">
          <MenuButton
            onSelect={openMenuPage}
            onDestination={chooseDestination}
            profile={profile}
            onManageAccount={onManageAccount}
            accountControl={accountControl}
            counts={{ tasks: taskCount, messages: messageCount }}
          />
        </div>
      </aside>

      <div className="shell-main flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
        {menuPage ? (
          <MenuPageView
            page={menuPage}
            board={board}
            activity={activity}
            resetMinute={resetMinute}
            routings={routings}
            events={events}
            resources={resources}
            categories={categories}
            contacts={invites}
            error={error}
            buildInfo={buildInfo}
            vapidPublicKey={vapidPublicKey}
            update={update}
            themePreference={theme.preference}
            themeResolved={theme.resolved}
            onThemeChange={theme.setPreference}
            badgeCounts={{ tasks: taskCount, messages: messageCount }}
            badgePolicy={badgePolicy.policy}
            onBadgePolicyChange={badgePolicy.setPolicy}
            onSignOut={onSignOut}
            onActivityChange={(value) => void changeActivity(value)}
            onResetMinuteChange={(value) => void changeResetMinute(value)}
            onCreateRouting={(name, cadence, title) => submitRouting(name, cadence, title)}
            onCreate={(kind) => openForm(kind)}
            onOpenGroups={() => chooseDestination("groups")}
            onBack={resetPanes}
          />
        ) : (
          <>
            <header className="flex shrink-0 items-center gap-2 border-b px-3 py-2">
              <MenuButton
                onSelect={openMenuPage}
                onDestination={chooseDestination}
                profile={profile}
                onManageAccount={onManageAccount}
                accountControl={accountControl}
                counts={{ tasks: taskCount, messages: messageCount }}
                className="lg:hidden"
              />
              <div className="flex min-w-0 flex-1 items-center gap-2">
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      aria-label="Group switcher"
                      className="max-w-[12rem]"
                    >
                      <span className="truncate">
                        {filterGroup ? filterGroup.name : "Groups"}
                      </span>
                      <ChevronDown aria-hidden="true" className="shrink-0" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem onSelect={() => changeFilterGroup(undefined)}>All</DropdownMenuItem>
                    {groups.map((group) => (
                      <DropdownMenuItem key={group.id} onSelect={() => changeFilterGroup(group.id)}>
                        {group.name}
                        {group.isDefault ? " (default)" : ""}
                      </DropdownMenuItem>
                    ))}
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
              <Button
                type="button"
                size="icon"
                className="shrink-0"
                aria-label={createByDestination[destination].label}
                onClick={() => openForm(createByDestination[destination].form)}
              >
                <Plus aria-hidden="true" />
              </Button>
            </header>

            {destination === "tasks" ? (
              <div className="chip-row shrink-0 border-b px-3 py-2">
                <Tabs value={chip} onValueChange={(value) => chooseChip(value as Chip)}>
                  <TabsList className="w-full justify-start overflow-x-auto">
                    {CHIPS.map((item) => {
                      const count = chipBadge(board, item.id, rows);
                      return (
                        <TabsTrigger key={item.id} value={item.id}>
                          {item.label}
                          {count > 0 ? <Badge variant="secondary">{count}</Badge> : null}
                        </TabsTrigger>
                      );
                    })}
                  </TabsList>
                </Tabs>
              </div>
            ) : null}

            <div className="shell-body flex min-h-0 flex-1 overflow-hidden">
              <div className="shell-panes flex min-h-0 w-full" data-pane={pane}>
                <ScrollArea
                  className="list-pane min-h-0 border-r bg-background"
                  role="region"
                  aria-label={DESTINATIONS.find((item) => item.id === destination)?.label}
                  onPointerDown={onListPointerDown}
                  onPointerUp={onListPointerUp}
                  onPointerCancel={() => {
                    swipe.current = null;
                  }}
                >
                  <div
                    key={destination === "tasks" ? `${chip}-${slide}` : destination}
                    className={cn(
                      "nav-clearance",
                      slide === "left" && "board-slide-left",
                      slide === "right" && "board-slide-right",
                    )}
                    style={{ touchAction: "pan-y" }}
                  >
                    {!ready ? <p className="px-4 text-sm text-muted-foreground">Loading…</p> : null}
                    {renderList()}
                  </div>
                </ScrollArea>

                <section className="detail-pane min-h-0 bg-background" aria-label="Detail">
                  {error && !form ? (
                    <p role="alert" className="m-4 rounded-md bg-destructive/10 p-2 text-sm text-destructive">
                      {error}
                    </p>
                  ) : null}
                  {form ? (
                    renderForm(form)
                  ) : selectedGroup ? (
                    <GroupDetail
                      group={selectedGroup}
                      invited={selectedInvites}
                      me={me}
                      onBack={resetPanes}
                      onInvite={() => openForm("invite")}
                      onCreateGroup={() => openForm("group")}
                      onEdit={() => openForm("editGroup")}
                    />
                  ) : selected ? (
                    <RowDetail
                      row={selected}
                      groupName={groups.find((item) => item.id === selected.groupId)?.name}
                      categoryName={
                        categories.find((item) => item.id === selected.categoryId)?.name ??
                        categories.find((item) => item.id === selected.categoryId)?.title
                      }
                      tasks={(board?.tasks ?? []).map((task) => ({ id: String(task.id), title: task.title }))}
                      onBack={resetPanes}
                      onEdit={
                        selected.type === "task" || selected.type === "message"
                          ? () => openEditor(selected)
                          : undefined
                      }
                      onAction={() => void rowAction(selected)}
                      onSecondary={
                        selected.type === "invite" ? () => void declineInvite(selected) : undefined
                      }
                      onAnswer={(optionId) => void submitAnswer(selected, optionId)}
                      onLog={(amount) => {
                        if (selected.progressionId) void submitLog(selected.progressionId, amount);
                      }}
                      onAddStep={(taskId) => {
                        if (selected.questId) void submitQuestStep(selected.questId, taskId);
                      }}
                    />
                  ) : (
                    <div className="flex h-full items-center justify-center text-sm text-muted-foreground">
                      Select an item.
                    </div>
                  )}
                </section>
              </div>
            </div>

            <nav className="destination-bar lg:hidden" aria-label="Primary">
              <div className="destination-panel">
                {DESTINATIONS.map((item) => {
                  const Icon = DESTINATION_ICONS[item.id];
                  const count = destinationCounts[item.id] ?? 0;
                  return (
                    <Button
                      key={item.id}
                      type="button"
                      variant="ghost"
                      className="destination-button"
                      aria-label={count > 0 ? `${item.label}, ${count} new` : item.label}
                      aria-current={destination === item.id ? "page" : undefined}
                      onClick={() => chooseDestination(item.id)}
                    >
                      <span className="destination-icon">
                        <Icon aria-hidden="true" strokeWidth={destination === item.id ? 2.4 : 1.8} />
                        {count > 0 ? <span className="destination-count">{count}</span> : null}
                      </span>
                      <span className="destination-label">{item.label}</span>
                    </Button>
                  );
                })}
              </div>
            </nav>
          </>
        )}
      </div>

      {burst ? (
        <div className="xp-float" aria-hidden="true">
          +{burst.xp} XP
        </div>
      ) : null}
      {undo ? (
        <div className="undo-toast" role="status">
          <span className="undo-copy">
            <span className="undo-kicker">Completed</span>
            <span className="undo-title">{undo.title}</span>
          </span>
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="shrink-0"
            onClick={() => {
              const pending = undo;
              setUndo(null);
              setJustDone((previous) => {
                const next = new Set(previous);
                next.delete(`task:${pending.id}`);
                return next;
              });
              if (offline) return;
              void toggleTask({ id: pending.id });
            }}
          >
            Undo
          </Button>
        </div>
      ) : null}

      {confirmDelete ? (
        <DeleteConfirm
          title="Delete task?"
          description="This removes the task from the board."
          confirmLabel="Delete"
          onCancel={() => setConfirmDelete(null)}
          onConfirm={() => void deleteSelectedTask()}
        />
      ) : null}
      </div>
    </>
  );
}
