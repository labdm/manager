import { useCallback, useEffect, useState } from "react";
import { useConvex } from "convex/react";
import type { FunctionReference } from "convex/server";
import { ArrowLeft, Bell, BellOff } from "lucide-react";
import { Badge } from "./components/ui/badge";
import { Button } from "./components/ui/button";
import { ActivityControl } from "./Forms";
import { BadgeSettings } from "./BadgeSettings";
import type { BadgeCounts, BadgePolicy } from "./appBadge";
import { HapticsSettings } from "./HapticsSettings";
import { SwipeSettings } from "./SwipeSettings";
import { Input } from "./components/ui/input";
import { ManagePage } from "./ManagePage";
import { achievementCounts } from "./shellFacts";
import { hapticsSupported, playCompleteSound, readSoundMuted, writeSoundMuted } from "./feedback";
import {
  localPushEndpoint,
  subscribeToPush,
  unsubscribeFromPush,
  usePushCapability,
  watchPushTimings,
  type PushTimingReport,
} from "./pushClient";
import {
  pushStatusRef,
  removePushSubscriptionRef,
  savePushSubscriptionRef,
  sendTestPushRef,
} from "./homeApi";
import { useOnlineMutation } from "./offline";
import { minutesToTimeStr, timeStrToMinutes } from "./taskFacts";
import { ThemeSettings } from "./ThemeSettings";
import type { ResolvedTheme, ThemePreference } from "./theme";
import { CHANGELOG, DONATE_URL } from "./support";
import type { BoardSlice } from "./homeTypes";
import type {
  ActivityValue,
  CategoryRecord,
  InviteItem,
  MenuPage,
  ResourceRecord,
  RoutingItem,
  UpdateControl,
} from "./shellTypes";

export interface BuildInfo {
  version: string;
  sha: string;
  builtAt: string;
}

export interface MenuPageViewProps {
  page: MenuPage;
  board: BoardSlice | null;
  activity: ActivityValue;
  themePreference: ThemePreference;
  themeResolved: ResolvedTheme;
  onThemeChange: (value: ThemePreference) => void;
  badgeCounts?: BadgeCounts;
  badgePolicy?: BadgePolicy;
  onBadgePolicyChange?: (value: BadgePolicy) => void;
  resetMinute: number;
  routings: RoutingItem[];
  events: ReadonlyArray<{ id: string; title: string; kind?: string }>;
  resources: ResourceRecord[];
  categories: CategoryRecord[];
  contacts: InviteItem[];
  error?: string | null;
  buildInfo?: BuildInfo;
  vapidPublicKey?: string;
  update?: UpdateControl;
  onSignOut?: () => void;
  onActivityChange: (value: ActivityValue) => void;
  onResetMinuteChange: (value: number) => void;
  onCreateRouting: (name: string, cadence: "daily" | "weekly" | "monthly", title: string) => Promise<void> | void;
  onCreate: (kind: "resource" | "category" | "group" | "quest" | "progression") => void;
  onOpenGroups: () => void;
  onBack: () => void;
}

const TITLES: Record<MenuPage, string> = {
  achievements: "Achievements",
  manage: "Manage",
  settings: "Settings",
  about: "About",
  changelog: "Changelog",
};

function Notifications({ vapidPublicKey }: { vapidPublicKey?: string }) {
  const convex = useConvex() as {
    query?: (ref: FunctionReference<"query">, args: Record<string, never>) => Promise<unknown>;
  };
  const save = useOnlineMutation(savePushSubscriptionRef);
  const sendTest = useOnlineMutation(sendTestPushRef);
  const remove = useOnlineMutation(removePushSubscriptionRef);
  const [message, setMessage] = useState<string | null>(null);
  const [timing, setTiming] = useState<PushTimingReport | null>(null);
  const [server, setServer] = useState<{ subscribed: boolean; endpoints: string[] } | null>(null);
  const [localEndpoint, setLocalEndpoint] = useState<string | null>(null);
  const capability = usePushCapability();

  const refresh = useCallback(async () => {
    setLocalEndpoint(await localPushEndpoint());
    try {
      const result = await convex.query?.(pushStatusRef, {});
      if (result && typeof result === "object") {
        const value = result as { subscribed?: boolean; endpoints?: string[] };
        setServer({
          subscribed: value.subscribed === true,
          endpoints: Array.isArray(value.endpoints) ? value.endpoints : [],
        });
      } else {
        setServer(null);
      }
    } catch {
      setServer(null);
    }
  }, [convex]);

  useEffect(() => {
    void refresh();
    return watchPushTimings(setTiming);
  }, [refresh]);

  const isOn = Boolean(localEndpoint && server?.endpoints.includes(localEndpoint));
  const canTurnOn =
    Boolean(vapidPublicKey) &&
    capability.supported &&
    !capability.needsInstall &&
    capability.permission !== "denied" &&
    capability.permission !== "unavailable";

  const label = !vapidPublicKey
    ? "Not configured"
    : capability.needsInstall
      ? "Install required"
      : !capability.supported
        ? "Not supported"
        : capability.permission === "denied"
          ? "Blocked"
          : isOn
            ? "On"
            : "Off";
  const hint = !vapidPublicKey
    ? "This build has no notification key."
    : capability.needsInstall
      ? "On iPhone and iPad, add Manager to the Home Screen, keep Open as Web App on, then launch it from there."
      : label === "Blocked"
        ? "Allow notifications for Manager in Settings → Notifications."
        : label === "Not supported"
          ? "This browser cannot receive Web Push."
          : label === "On"
            ? "Task reminders and messages arrive on this device. The icon badge is configured below."
            : "Turn on to receive task reminders and test notifications on this device.";
  const Icon = isOn ? Bell : BellOff;

  return (
    <section className="flex flex-col gap-2 rounded-xl border bg-card p-3">
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-2">
          <Icon aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
          <div>
            <h3 className="text-sm font-medium">Notifications</h3>
            <p className="text-xs text-muted-foreground">{hint}</p>
          </div>
        </div>
        <Badge variant={isOn ? "default" : "secondary"}>{label}</Badge>
      </div>
      <div className="flex flex-wrap gap-2">
        {isOn ? (
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              void unsubscribeFromPush()
                .then(async (endpoint) => {
                  if (endpoint) await remove({ endpoint });
                  await refresh();
                  setMessage("Notifications are off for this device.");
                })
                .catch((caught: unknown) => {
                  setMessage(caught instanceof Error ? caught.message : "Could not turn off notifications");
                });
            }}
          >
            Turn off
          </Button>
        ) : canTurnOn ? (
          <Button
            type="button"
            onClick={() => {
              void subscribeToPush(vapidPublicKey ?? "")
                .then((subscription) => save(subscription))
                .then(() => refresh())
                .then(() => setMessage("Notifications are on for this device."))
                .catch((caught: unknown) => {
                  setMessage(caught instanceof Error ? caught.message : "Could not turn on notifications");
                });
            }}
          >
            Turn on
          </Button>
        ) : null}
        <Button
          type="button"
          variant="outline"
          disabled={!server?.subscribed}
          onClick={() => {
            void sendTest({})
              .then(() => setMessage("Test notification queued. Keep this screen open to see timing."))
              .catch((caught: unknown) => {
                setMessage(caught instanceof Error ? caught.message : "Could not send a test");
              });
          }}
        >
          Send test notification
        </Button>
      </div>
      {message ? <p role="status" className="text-sm">{message}</p> : null}
      {timing ? (
        <p className="text-xs text-muted-foreground">
          Last push: {formatTiming(timing.queueMs)} queued, {formatTiming(timing.networkMs)} to device,{" "}
          {formatTiming(timing.displayMs)} to show.
        </p>
      ) : null}
    </section>
  );
}

function formatTiming(ms: number | undefined): string {
  return ms == null ? "?" : `${Math.max(0, Math.round(ms))} ms`;
}

function SoundToggle() {
  const [muted, setMuted] = useState(readSoundMuted);
  return (
    <section className="flex items-center justify-between rounded-xl border bg-card p-3">
      <div>
        <h3 className="text-sm font-medium">Sound</h3>
        <p className="text-xs text-muted-foreground">A short chime when you complete a task.</p>
      </div>
      <Button
        type="button"
        variant="outline"
        aria-pressed={!muted}
        onClick={() => {
          const next = !muted;
          writeSoundMuted(next);
          setMuted(next);
          if (!next) playCompleteSound();
        }}
      >
        {muted ? "Muted" : "On"}
      </Button>
    </section>
  );
}

/** Menu pages are plain pages with a title. None is a primary destination. */
export function MenuPageView({
  page,
  board,
  activity,
  themePreference,
  themeResolved,
  onThemeChange,
  badgeCounts,
  badgePolicy,
  onBadgePolicyChange,
  resetMinute,
  routings,
  events,
  resources,
  categories,
  contacts,
  error,
  buildInfo,
  vapidPublicKey,
  update,
  onSignOut,
  onActivityChange,
  onResetMinuteChange,
  onCreateRouting,
  onCreate,
  onOpenGroups,
  onBack,
}: MenuPageViewProps) {
  const title = TITLES[page];
  const counts = achievementCounts(board);
  const version = buildInfo?.version ?? "unknown";
  const sha = buildInfo?.sha ?? "dev";
  const builtAt = buildInfo?.builtAt ?? "";
  const checkForUpdate = update?.onCheck;

  useEffect(() => {
    if (page === "about" && checkForUpdate) void checkForUpdate();
  }, [page, checkForUpdate]);

  return (
    <section className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-4" aria-label={title}>
      <div className="flex items-center gap-2">
        <Button type="button" variant="ghost" size="icon" aria-label="Back" onClick={onBack}>
          <ArrowLeft aria-hidden="true" />
        </Button>
        <h2 className="text-xl font-semibold">{title}</h2>
      </div>
      {error && page !== "manage" ? (
        <p role="alert" className="rounded-md bg-destructive/10 p-2 text-sm text-destructive">
          {error}
        </p>
      ) : null}

      {page === "achievements" ? (
        <dl className="grid grid-cols-2 gap-2 text-sm">
          {[
            ["Completed tasks", counts.completedTasks],
            ["Missed tasks", counts.missedTasks],
            ["Superseded tasks", counts.supersededTasks],
            ["Progression current", counts.progressionCurrent],
            ["Progression target", counts.progressionTarget],
            ["Quests active", counts.questsActive],
            ["Quests completed", counts.questsCompleted],
          ].map(([label, value]) => (
            <div key={String(label)} className="flex items-center justify-between rounded-xl border bg-card p-3">
              <dt className="text-muted-foreground">{label}</dt>
              <dd><Badge variant="secondary">{value}</Badge></dd>
            </div>
          ))}
        </dl>
      ) : null}

      {page === "settings" ? (
        <div className="flex flex-col gap-3">
          <ActivityControl value={activity} onChange={onActivityChange} />
          <SwipeSettings />
          <ThemeSettings
            preference={themePreference}
            resolved={themeResolved}
            onChange={onThemeChange}
          />
          {badgeCounts && badgePolicy && onBadgePolicyChange ? (
            <BadgeSettings counts={badgeCounts} policy={badgePolicy} onChange={onBadgePolicyChange} />
          ) : null}
          <section className="flex flex-col gap-2 rounded-xl border bg-card p-3">
            <h3 className="text-sm font-medium">Reset time</h3>
            <p className="text-xs text-muted-foreground">
              Local time when daily, weekly and monthly tasks become open again.
            </p>
            <Input
              type="time"
              aria-label="Reset time"
              value={minutesToTimeStr(resetMinute)}
              onChange={(event) => {
                const value = timeStrToMinutes(event.target.value);
                if (value != null) onResetMinuteChange(value);
              }}
            />
          </section>
          <SoundToggle />
          {hapticsSupported() ? <HapticsSettings /> : null}
          <Notifications vapidPublicKey={vapidPublicKey} />
          {onSignOut ? (
            <section className="rounded-xl border bg-card p-3">
              <h3 className="text-sm font-medium">Account</h3>
              <p className="mt-1 text-xs text-muted-foreground">Sign out of Manager on this device.</p>
              <Button type="button" variant="outline" className="mt-3" onClick={onSignOut}>
                Sign out
              </Button>
            </section>
          ) : null}
        </div>
      ) : null}

      {page === "manage" ? (
        <ManagePage
          events={events}
          resources={resources}
          categories={categories}
          contacts={contacts}
          routings={routings}
          error={error}
          onCreate={onCreate}
          onCreateRouting={onCreateRouting}
          onOpenGroups={onOpenGroups}
        />
      ) : null}

      {page === "about" ? (
        <div className="flex flex-col gap-3 text-sm">
          <p className="text-lg font-semibold">Manager</p>
          {update ? (
            <section className="flex flex-col gap-2 rounded-xl border bg-card p-3">
              <h3 className="text-sm font-medium">Updates</h3>
              <p className="text-xs text-muted-foreground">
                {update.available
                  ? "A new version is ready."
                  : update.status === "checking"
                    ? "Checking for a new version…"
                    : update.status === "up-to-date"
                      ? "You are on the latest version."
                      : update.status === "unavailable"
                        ? "Updates are unavailable in this browser."
                        : "Checking when you open About."}
              </p>
              <div className="flex flex-wrap gap-2">
                {update.available ? (
                  <Button type="button" size="sm" onClick={update.onApply}>
                    Update now
                  </Button>
                ) : null}
                <Button type="button" size="sm" variant="ghost" onClick={() => void update.onCheck()}>
                  Check again
                </Button>
              </div>
            </section>
          ) : null}
          <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1">
            <dt className="text-muted-foreground">Version</dt>
            <dd>{version}</dd>
            <dt className="text-muted-foreground">Commit</dt>
            <dd className="font-mono">{sha}</dd>
            {builtAt ? (
              <>
                <dt className="text-muted-foreground">Built</dt>
                <dd>{builtAt}</dd>
              </>
            ) : null}
          </dl>
          <a className="text-primary underline-offset-4 hover:underline" href="https://manager.labdm.dev">
            manager.labdm.dev
          </a>
          <a className="text-primary underline-offset-4 hover:underline" href="https://github.com/labdm/manager">
            Source
          </a>
          <a className="text-primary underline-offset-4 hover:underline" href="/download">
            Downloads
          </a>
          <a className="text-primary underline-offset-4 hover:underline" href={DONATE_URL}>
            Support
          </a>
        </div>
      ) : null}

      {page === "changelog" ? (
        <ol className="flex flex-col gap-4">
          {CHANGELOG.map((entry) => (
            <li key={entry.version} className="rounded-xl border bg-card p-3">
              <p className="font-medium">
                {entry.version} <span className="text-sm font-normal text-muted-foreground">{entry.date}</span>
              </p>
              <ul className="mt-2 list-disc pl-5 text-sm text-muted-foreground">
                {entry.items.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </li>
          ))}
        </ol>
      ) : null}
    </section>
  );
}
