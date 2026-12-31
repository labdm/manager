import { useEffect, useState, type FormEvent } from "react";
import { calendarKindFromTitle, resolveCalendarKind } from "@manager/backend/convex/lib/calendarKind";
import { Input } from "./components/ui/input";
import { useLucideIcon } from "./iconCatalog";
import { cn } from "./lib/utils";
import { colorClass } from "./shellFacts";
import type { CategoryRecord, GroupItem, TaskFormDraft } from "./shellTypes";

import { DeleteLink, Field, FormActions, FormFrame } from "./formPrimitives";
export function CategoryField({
  categories,
  value,
  onChange,
}: {
  categories: ReadonlyArray<CategoryRecord>;
  value?: string | null;
  onChange: (categoryId: string | null) => void;
}) {
  const selected = categories.find((category) => category.id === value);
  const selectedIcon = useLucideIcon(selected?.icon);
  const Icon = selected ? selectedIcon : null;
  return (
    <Field label="Category">
      <span className="flex items-center gap-2">
        {Icon ? (
          <span className={cn("flex size-9 shrink-0 items-center justify-center rounded-md", colorClass(selected?.color))}>
            <Icon className="size-4" aria-hidden="true" />
          </span>
        ) : null}
        <select
          className="flex h-9 w-full min-w-0 rounded-md border border-input bg-background px-3 text-base sm:text-sm"
          value={value ?? ""}
          onChange={(event) => onChange(event.target.value || null)}
        >
          <option value="">No category</option>
          {categories.map((category) => (
            <option key={category.id} value={category.id}>
              {category.name ?? category.title ?? "Category"}
            </option>
          ))}
        </select>
      </span>
    </Field>
  );
}

const ITEM_KIND_OPTIONS = [
  { id: "task", label: "Task" },
  { id: "visit", label: "Visit" },
  { id: "lesson", label: "Lesson" },
  { id: "meeting", label: "Meeting" },
  { id: "appointment", label: "Appointment" },
] as const;

export function emptyTaskDraft(): TaskFormDraft {
  return {
    title: "",
    itemKind: "task",
    plannedDay: "",
    startsAt: "",
    endsAt: "",
    routine: "none",
    every: 2,
    everyUnit: "weeks",
    waiting: false,
    waitingReason: "",
    remindAt: "",
    remindTime: "",
  };
}

function categoriesInGroup(
  categories: ReadonlyArray<CategoryRecord>,
  groupId?: string,
): ReadonlyArray<CategoryRecord> {
  if (!groupId) return categories.filter((category) => !category.groupId);
  return categories.filter((category) => !category.groupId || category.groupId === groupId);
}

/**
 * Keep a saved category until the list has loaded. Once it has, the category
 * stays only when that list shows it belongs to the chosen group.
 */
function categoryFitsGroup(
  categories: ReadonlyArray<CategoryRecord>,
  categoryId: string | undefined,
  groupId: string | undefined,
  categoriesReady: boolean,
): boolean {
  if (!categoryId) return true;
  if (!categoriesReady) return true;
  if (!groupId) return false;
  const category = categories.find((item) => item.id === categoryId);
  if (!category) return false;
  return !category.groupId || category.groupId === groupId;
}

export function TaskForm({
  onSubmit,
  onCancel,
  error,
  initialDraft,
  editing = false,
  onDelete,
  categories = [],
  categoriesReady = true,
  groups = [],
  defaultGroupId,
}: {
  onSubmit: (draft: TaskFormDraft) => Promise<void> | void;
  onCancel: () => void;
  error?: string | null;
  initialDraft?: TaskFormDraft;
  editing?: boolean;
  onDelete?: () => void;
  categories?: ReadonlyArray<CategoryRecord>;
  /** False while the category list is still loading. A saved category is kept until then. */
  categoriesReady?: boolean;
  groups?: ReadonlyArray<Pick<GroupItem, "id" | "name" | "isDefault">>;
  /** Used when the draft has no group yet, including a new task. */
  defaultGroupId?: string;
}) {
  const [draft, setDraft] = useState<TaskFormDraft>(() => {
    const next = { ...emptyTaskDraft(), ...initialDraft };
    if (!next.groupId && defaultGroupId) next.groupId = defaultGroupId;
    if (!categoryFitsGroup(categories, next.categoryId, next.groupId, categoriesReady)) {
      next.categoryId = undefined;
    }
    return next;
  });
  const [pending, setPending] = useState(false);

  useEffect(() => {
    if (draft.groupId || groups.length === 0) return;
    const next = groups.find((group) => group.isDefault)?.id ?? groups[0]?.id;
    if (!next) return;
    setDraft((current) => {
      if (current.groupId) return current;
      return {
        ...current,
        groupId: next,
        categoryId: categoryFitsGroup(categories, current.categoryId, next, categoriesReady)
          ? current.categoryId
          : undefined,
      };
    });
  }, [categories, categoriesReady, draft.groupId, groups]);

  useEffect(() => {
    if (!categoriesReady || !draft.categoryId || !draft.groupId) return;
    if (categoryFitsGroup(categories, draft.categoryId, draft.groupId, true)) return;
    setDraft((current) =>
      categoryFitsGroup(categories, current.categoryId, current.groupId, true)
        ? current
        : { ...current, categoryId: undefined },
    );
  }, [categories, categoriesReady, draft.categoryId, draft.groupId]);
  const detected = calendarKindFromTitle(draft.title);
  const selectedKind = resolveCalendarKind(draft) ?? "task";
  const calendar = selectedKind !== "task";

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!draft.title.trim() || pending) return;
    setPending(true);
    try {
      await onSubmit(draft);
    } finally {
      setPending(false);
    }
  }

  return (
    <FormFrame
      title={calendar ? (editing ? "Edit event" : "New event") : editing ? "Edit task" : "New task"}
      onCancel={onCancel}
      error={error}
    >
      <form onSubmit={(event) => void submit(event)} className="flex min-h-0 flex-1 flex-col gap-4">
        <Field label="Title">
          <Input
            value={draft.title}
            onChange={(event) => setDraft({ ...draft, title: event.target.value })}
            placeholder={calendar ? "Piano lesson" : "What needs doing?"}
          />
        </Field>
        <Field label="Kind">
          <select
            className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-base sm:text-sm"
            value={selectedKind}
            onChange={(event) =>
              setDraft({
                ...draft,
                itemKind: event.target.value as TaskFormDraft["itemKind"],
              })
            }
          >
            {ITEM_KIND_OPTIONS.map((option) => (
              <option
                key={option.id}
                value={option.id}
                disabled={option.id === "task" && detected != null}
              >
                {option.label}
              </option>
            ))}
          </select>
        </Field>
        {calendar ? (
          <>
            <Field label="Starts">
              <Input
                type="datetime-local"
                value={draft.startsAt}
                onChange={(event) => setDraft({ ...draft, startsAt: event.target.value })}
              />
            </Field>
            <Field label="Ends">
              <Input
                type="datetime-local"
                value={draft.endsAt}
                onChange={(event) => setDraft({ ...draft, endsAt: event.target.value })}
              />
            </Field>
          </>
        ) : (
          <>
            <Field label="Group">
              <select
                className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-base sm:text-sm"
                value={draft.groupId ?? ""}
                onChange={(event) => {
                  const groupId = event.target.value || undefined;
                  setDraft({
                    ...draft,
                    groupId,
                    categoryId: categoryFitsGroup(categories, draft.categoryId, groupId, categoriesReady)
                      ? draft.categoryId
                      : undefined,
                  });
                }}
              >
                {groups.length === 0 ? <option value="">No groups yet</option> : null}
                {groups.map((group) => (
                  <option key={group.id} value={group.id}>
                    {group.name}
                    {group.isDefault ? " (default)" : ""}
                  </option>
                ))}
              </select>
            </Field>
            <CategoryField
              categories={categoriesInGroup(categories, draft.groupId)}
              value={draft.categoryId}
              onChange={(categoryId) => setDraft({ ...draft, categoryId: categoryId ?? undefined })}
            />
          </>
        )}
        {calendar ? null : (
          <>
            <Field label="Notes">
              <Input
                value={draft.notes ?? ""}
                onChange={(event) => setDraft({ ...draft, notes: event.target.value })}
                placeholder="Optional detail"
              />
            </Field>
            <Field label="Planned day">
              <Input
                type="date"
                value={draft.plannedDay}
                onChange={(event) => setDraft({ ...draft, plannedDay: event.target.value })}
              />
            </Field>
            <Field label="Reset">
              <select
                className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-base sm:text-sm"
                value={draft.routine}
                onChange={(event) =>
                  setDraft({ ...draft, routine: event.target.value as TaskFormDraft["routine"] })
                }
              >
                <option value="none">Never — stays until done</option>
                <option value="daily">Daily</option>
                <option value="weekly">Weekly</option>
                <option value="monthly">Monthly</option>
                <option value="interval">Every N days or weeks</option>
              </select>
              <p className="text-xs text-muted-foreground">
                A finished repeating task stays visible as done until its next reset.
              </p>
            </Field>
            {draft.routine === "interval" ? (
              <div className="flex gap-2">
                <Field label="Every">
                  <Input
                    type="number"
                    min={1}
                    max={366}
                    value={draft.every}
                    onChange={(event) => setDraft({ ...draft, every: Number(event.target.value) })}
                  />
                </Field>
                <Field label="Unit">
                  <select
                    className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-base sm:text-sm"
                    value={draft.everyUnit}
                    onChange={(event) =>
                      setDraft({
                        ...draft,
                        everyUnit: event.target.value as TaskFormDraft["everyUnit"],
                      })
                    }
                  >
                    <option value="days">days</option>
                    <option value="weeks">weeks</option>
                  </select>
                </Field>
              </div>
            ) : null}
            <label className="flex shrink-0 items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={draft.waiting}
                onChange={(event) => setDraft({ ...draft, waiting: event.target.checked })}
              />
              Waiting until unblocked
            </label>
            {draft.waiting ? (
              <Field label="Waiting reason">
                <Input
                  value={draft.waitingReason}
                  onChange={(event) => setDraft({ ...draft, waitingReason: event.target.value })}
                  placeholder="Waiting for the accountant"
                />
              </Field>
            ) : null}
            {draft.routine === "none" ? (
              <Field label="Remind at">
                <Input
                  type="datetime-local"
                  value={draft.remindAt}
                  onChange={(event) => setDraft({ ...draft, remindAt: event.target.value })}
                />
              </Field>
            ) : (
              <Field label="Remind at">
                <Input
                  type="time"
                  value={draft.remindTime}
                  onChange={(event) => setDraft({ ...draft, remindTime: event.target.value })}
                />
              </Field>
            )}
          </>
        )}
        {onDelete ? (
          <DeleteLink label={calendar ? "Delete event" : "Delete task"} onClick={onDelete} />
        ) : null}
        <FormActions
          primaryLabel={
            calendar
              ? editing
                ? "Save event"
                : "Add to calendar"
              : editing
                ? "Save task"
                : "Create task"
          }
          disabled={pending}
        />
      </form>
    </FormFrame>
  );
}

