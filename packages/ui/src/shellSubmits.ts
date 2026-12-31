import {
} from "react";
import {
  calendarKindFromTitle,
  calendarTaskRefusal,
  resolveCalendarKind,
} from "@manager/backend/convex/lib/calendarKind";
import {
  type AppearanceDraft,
} from "./Forms";
import { friendlyError } from "./ErrorReporting";
import { playCompleteSound, triggerFeedback } from "./feedback";
import {
  eventSpanFromDraft,
  taskPayloadFromForm,
  taskUpdatePayloadFromForm,
} from "./shellFacts";
import {
  type ActivityValue,
  type Destination,
  type FeedRow,
  type FormKind,
  type TaskFormDraft,
} from "./shellTypes";
import { type SwipeAction } from "./rowSwipe";
import { minutesToTimeStr, timestampToCivilDay, timestampToDateTimeLocal } from "./taskFacts";
import "./styles.css";
import "./shell.css";

import { TIMEZONE, type ShellData } from "./shellData";
import type { ShellNav } from "./shellNav";

export function useShellSubmits(data: ShellData, nav: ShellNav) {
  const {
    toggleTask,
    setWaiting,
    acceptInvite,
    declineInviteMutation,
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
    setError,
    setActivity,
    setActivityKnown,
    setResetMinute,
    selectedGroupId,
    setSelectedGroupId,
    setSelected,
    editingRow,
    setEditingRow,
    setForm,
    confirmDelete,
    setConfirmDelete,
    justDone,
    setJustDone,
    setBurst,
    setUndo,
    setRevealed,
    board,
    groups,
    rows,
  } = data;
  const { openRow, closeFormToGroup, openEditor, openMenuPage } = nav;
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

  return {
    submitLog, submitAnswer, submitQuestStep, rowAction, runSwipe,
    respondToInvite, declineInvite, submitTask, taskDraftFromRow,
    submitTaskEdit, submitMessage, submitMessageEdit, submitGroup,
    submitGroupEdit, submitGroupDelete, submitInvite, submitCategory,
    submitResource, submitQuest, submitProgression, submitRouting,
    changeActivity, changeResetMinute, deleteSelectedTask,
    createByDestination,
  };
}
