import {
  useEffect,
  type PointerEvent as ReactPointerEvent,
} from "react";
import { chipAfterSwipe } from "./chipSwipe";
import { friendlyError } from "./ErrorReporting";
import { triggerFeedback } from "./feedback";
import {
  taskToRow,
} from "./shellFacts";
import {
  type Chip,
  type Destination,
  type FeedRow,
  type FormKind,
  type GroupItem,
  type MenuPage,
} from "./shellTypes";
import "./styles.css";
import "./shell.css";

import { type ShellData } from "./shellData";

export function useShellNav(data: ShellData) {
  const {
    markSeen,
    readAlert,
    markInviteSeen,
    initialLocation,
    setError,
    destination,
    setDestination,
    chip,
    setChip,
    groupId,
    setGroupId,
    setSelectedGroupId,
    setSelected,
    setEditingRow,
    setForm,
    setMenuPage,
    locallySeen,
    setLocallySeen,
    setJustDone,
    setBurst,
    setSlide,
    swipe,
    openedFromUrl,
    pendingTaskId,
    setPendingTaskId,
    boardSettled,
    setRevealed,
    boardSubscription,
    reminderTaskSubscription,
    groupsSubscription,
    board,
    groups,
    rows,
  } = data;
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

  useEffect(() => {
    if (openedFromUrl.current) return;
    const taskId = pendingTaskId;
    if (taskId) {
      // A malformed id fails the tasks:get subscription; drop it instead
      // of blocking URL selection forever.
      if (reminderTaskSubscription.error) {
        setPendingTaskId(undefined);
        return;
      }
      const task = reminderTaskSubscription.data;
      if (task === undefined) return;
      if (task) {
        // Wait until the default group is known (from the board or the
        // groups list) so the detail does not label a default-group task
        // as shared. If both queries fail, open anyway: a wrong label is
        // better than a reminder that never opens.
        const defaultGroupId =
          board?.defaultGroupId ?? groups.find((group) => group.isDefault)?.id;
        if (!defaultGroupId && !boardSubscription.error && !groupsSubscription.error) {
          return;
        }
        openedFromUrl.current = true;
        setPendingTaskId(undefined);
        if (destination !== "tasks") setDestination("tasks");
        if (groupId && task.groupId && task.groupId !== groupId) {
          setGroupId(task.groupId);
        }
        const section = task.section;
        if (section === "daily" || section === "weekly" || section === "monthly") {
          setChip(section);
        } else {
          setChip("all");
        }
        openRow(taskToRow(task, locallySeen, Date.now(), defaultGroupId));
        return;
      }
      // The reminder id names a task that already existed when the reminder
      // was sent, so once the ready-time reconcile has settled and the task
      // still does not resolve, it is deleted or finished. Drop the id
      // without moving the person from the slice they started on.
      if (boardSettled) setPendingTaskId(undefined);
      return;
    }
    if (!board || !initialLocation.selectedId || destination !== "tasks") return;
    const row = rows.find((item) => item.id === initialLocation.selectedId);
    if (!row) return;
    openedFromUrl.current = true;
    openRow(row);
  }, [
    board,
    boardSettled,
    boardSubscription.error,
    destination,
    groupId,
    groups,
    groupsSubscription.error,
    initialLocation.selectedId,
    locallySeen,
    pendingTaskId,
    reminderTaskSubscription.data,
    reminderTaskSubscription.error,
    rows,
  ]);

  return {
    resetPanes, openGroup, chooseDestination, changeFilterGroup, chooseChip,
    onListPointerDown, onListPointerUp, openMenuPage, openForm, openEditor,
    closeFormToGroup, openRow,
  };
}

export type ShellNav = ReturnType<typeof useShellNav>;
