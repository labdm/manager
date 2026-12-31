import {
  type CSSProperties,
  type ReactNode,
} from "react";
import {
  Plus,
  ChevronDown,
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
  DeleteConfirm,
} from "./Forms";
import { MenuButton, type ShellProfile } from "./AppMenu";
import { MenuPageView, type BuildInfo } from "./MenuPages";
import { GroupDetail, RowDetail } from "./ShellDetails";
import { cn } from "./lib/utils";
import { OfflineBanner } from "./offline";
import {
  chipBadge,
} from "./shellFacts";
import {
  CHIPS,
  DESTINATIONS,
  type Chip,
  type UpdateControl,
} from "./shellTypes";
import "./styles.css";
import "./shell.css";

import { DESTINATION_ICONS, useShellData } from "./shellData";
import { useShellActions } from "./shellActions";
import { ShellFormPane, ShellListPane } from "./ShellPanes";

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
  const data = useShellData();
  const actions = useShellActions(data);
  const {
    theme, badgePolicy, offline, toggleTask, ready, error, activity,
    resetMinute, destination, chip, selected, form, menuPage, confirmDelete,
    setConfirmDelete, setJustDone, burst, undo, setUndo, swipe,
    visibleViewportHeight, board, groups, invites, categories, resources,
    routings, me, events, messageCount, taskCount, destinationCounts, rows,
    selectedGroup, filterGroup, slide, selectedInvites,
  } = data;
  const {
    resetPanes, chooseDestination, changeFilterGroup, chooseChip, onListPointerDown,
    onListPointerUp, openMenuPage, openForm, openEditor, rowAction,
    declineInvite, submitLog, submitAnswer, submitQuestStep, submitRouting,
    changeActivity, changeResetMinute,
    deleteSelectedTask, createByDestination,
  } = actions;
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
                    <ShellListPane data={data} actions={actions} />
                  </div>
                </ScrollArea>

                <section className="detail-pane min-h-0 bg-background" aria-label="Detail">
                  {error && !form ? (
                    <p role="alert" className="m-4 rounded-md bg-destructive/10 p-2 text-sm text-destructive">
                      {error}
                    </p>
                  ) : null}
                  {form ? (
                    <ShellFormPane data={data} actions={actions} kind={form} />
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

