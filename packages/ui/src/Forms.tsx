import { useDeferredValue, useEffect, useState, type FormEvent, type ReactNode } from "react";
import { calendarKindFromTitle, resolveCalendarKind } from "@manager/backend/convex/lib/calendarKind";
import { ArrowLeft, Search } from "lucide-react";
import { Button } from "./components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "./components/ui/dialog";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "./components/ui/sheet";
import { Input } from "./components/ui/input";
import { iconChoices, resolveLucideIcon } from "./iconCatalog";
import { cn } from "./lib/utils";
import { COLOR_OPTIONS, colorClass } from "./shellFacts";
import type { ActivityValue, CategoryRecord, GroupItem, TaskFormDraft } from "./shellTypes";

export function FormFrame({
  title,
  onCancel,
  error,
  children,
}: {
  title: string;
  onCancel: () => void;
  error?: string | null;
  children: ReactNode;
}) {
  return (
    <section
      className="nav-clearance flex h-full min-h-0 flex-col p-4"
      aria-label={title}
    >
      <header className="flex shrink-0 items-center gap-2">
        <Button type="button" variant="ghost" size="icon" aria-label="Back" onClick={onCancel}>
          <ArrowLeft aria-hidden="true" />
        </Button>
        <h2 className="text-lg font-semibold">{title}</h2>
      </header>
      {error ? (
        <p role="alert" className="mt-3 shrink-0 rounded-md bg-destructive/10 p-2 text-sm text-destructive">
          {error}
        </p>
      ) : null}
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto pt-4">
        {children}
      </div>
    </section>
  );
}

/**
 * Delete is never the primary button. Edit screens use this text link, then
 * ask before anything is removed. The back arrow remains the way out.
 */
export function DeleteLink({
  label,
  onClick,
  disabled,
  type = "button",
}: {
  label: string;
  onClick?: () => void;
  disabled?: boolean;
  type?: "button" | "submit";
}) {
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      className="w-fit rounded text-sm text-muted-foreground underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50"
    >
      {label}
    </button>
  );
}

/** Asks before a delete link removes a record. Cancel stays the button. */
export function DeleteConfirm({
  title,
  description,
  confirmLabel,
  onCancel,
  onConfirm,
}: {
  title: string;
  description: string;
  confirmLabel: string;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const isPhone =
    typeof window !== "undefined" && window.matchMedia?.("(max-width: 767px)").matches;
  const body = (
    <>
      {isPhone ? (
        <SheetHeader>
          <SheetTitle>{title}</SheetTitle>
          <SheetDescription>{description}</SheetDescription>
        </SheetHeader>
      ) : (
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
      )}
      <div className="flex items-center justify-end gap-4">
        <DeleteLink label={confirmLabel} onClick={onConfirm} />
        <Button type="button" variant="outline" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </>
  );

  if (isPhone) {
    return (
      <Sheet open onOpenChange={(open) => (!open ? onCancel() : undefined)}>
        <SheetContent side="bottom" aria-label={title}>
          {body}
        </SheetContent>
      </Sheet>
    );
  }
  return (
    <Dialog open onOpenChange={(open) => (!open ? onCancel() : undefined)}>
      <DialogContent aria-label={title}>{body}</DialogContent>
    </Dialog>
  );
}

/** The primary action stays on the right. Delete is not part of this row. */
export function FormActions({
  primaryLabel,
  disabled,
}: {
  primaryLabel: string;
  disabled?: boolean;
}) {
  return (
    <div className="sticky bottom-0 mt-auto flex items-center justify-end gap-3 border-t bg-background py-3">
      <Button type="submit" disabled={disabled} className="shrink-0">
        {primaryLabel}
      </Button>
    </div>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="flex shrink-0 flex-col gap-1 text-sm font-medium">
      {label}
      {children}
    </label>
  );
}

function CategoryField({
  categories,
  value,
  onChange,
}: {
  categories: ReadonlyArray<CategoryRecord>;
  value?: string | null;
  onChange: (categoryId: string | null) => void;
}) {
  const selected = categories.find((category) => category.id === value);
  const Icon = selected ? resolveLucideIcon(selected.icon) : null;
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

export function MessageForm({
  onSubmit,
  onCancel,
  error,
  initialTitle = "",
  initialBody = "",
  initialCategoryId,
  editing = false,
  categories = [],
}: {
  onSubmit: (title: string, body: string, categoryId: string | null) => Promise<void> | void;
  onCancel: () => void;
  error?: string | null;
  initialTitle?: string;
  initialBody?: string;
  initialCategoryId?: string | null;
  editing?: boolean;
  categories?: ReadonlyArray<CategoryRecord>;
}) {
  const [title, setTitle] = useState(initialTitle);
  const [body, setBody] = useState(initialBody);
  const [categoryId, setCategoryId] = useState<string | null>(initialCategoryId ?? null);

  return (
    <FormFrame title={editing ? "Edit message" : "New message"} onCancel={onCancel} error={error}>
      <form
        className="flex min-h-0 flex-1 flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          if (title.trim()) void onSubmit(title.trim(), body.trim(), categoryId);
        }}
      >
        <Field label="Title">
          <Input value={title} onChange={(event) => setTitle(event.target.value)} />
        </Field>
        <Field label="Body">
          <Input value={body} onChange={(event) => setBody(event.target.value)} />
        </Field>
        <CategoryField categories={categories} value={categoryId} onChange={setCategoryId} />
        <FormActions primaryLabel={editing ? "Save message" : "Send message"} />
      </form>
    </FormFrame>
  );
}

export function NameForm({
  title,
  label,
  buttonLabel,
  onSubmit,
  onCancel,
  error,
}: {
  title: string;
  label: string;
  buttonLabel: string;
  onSubmit: (value: string) => Promise<void> | void;
  onCancel: () => void;
  error?: string | null;
}) {
  const [value, setValue] = useState("");
  return (
    <FormFrame title={title} onCancel={onCancel} error={error}>
      <form
        className="flex min-h-0 flex-1 flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          if (value.trim()) void onSubmit(value.trim());
        }}
      >
        <Field label={label}>
          <Input value={value} onChange={(event) => setValue(event.target.value)} />
        </Field>
        <FormActions primaryLabel={buttonLabel} />
      </form>
    </FormFrame>
  );
}

export interface AppearanceDraft {
  icon?: string;
  color?: string;
}

function AppearanceFields({
  icon,
  color,
  onChange,
}: {
  icon?: string;
  color?: string;
  onChange: (next: AppearanceDraft) => void;
}) {
  const [query, setQuery] = useState("");
  const deferredQuery = useDeferredValue(query);
  const choices = iconChoices(deferredQuery);
  const PreviewIcon = resolveLucideIcon(icon);

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <Field label="Icon">
        <span className="relative block">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            aria-label="Search icons"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search icons"
            className="pl-9"
          />
        </span>
      </Field>
      <div
        role="group"
        aria-label="Appearance preview"
        className="flex shrink-0 items-center gap-3 rounded-xl border bg-card p-3"
      >
        <span
          role="img"
          aria-label="Icon preview"
          className={cn("flex size-16 shrink-0 items-center justify-center rounded-2xl border", colorClass(color))}
        >
          <PreviewIcon className="size-9" aria-hidden="true" />
        </span>
        <span className="min-w-0">
          <span className="block truncate text-sm font-medium">{icon ?? "No icon selected"}</span>
          <span className="block truncate text-xs text-muted-foreground">
            {color ? `${color} preview` : "Default color preview"}
          </span>
        </span>
      </div>
      <div className="shrink-0">
        <span className="text-sm font-medium">Color</span>
        <div role="group" aria-label="Color choices" className="mt-1 flex flex-wrap gap-2">
          <button
            type="button"
            aria-label="Default color"
            aria-pressed={!color}
            title="Default color"
            className={cn(
              "size-7 rounded-full border-2 border-dashed border-muted-foreground/60 bg-background",
              !color ? "ring-2 ring-ring ring-offset-2" : "",
            )}
            onClick={() => onChange({ icon, color: undefined })}
          />
          {COLOR_OPTIONS.map((option) => (
            <button
              key={option.id}
              type="button"
              aria-label={option.label}
              aria-pressed={color === option.id}
              title={option.label}
              className={cn(
                "size-7 rounded-full border-2",
                colorClass(option.id),
                color === option.id ? "ring-2 ring-ring ring-offset-2" : "",
              )}
              onClick={() => onChange({ icon, color: option.id })}
            />
          ))}
        </div>
      </div>
      <div
        role="group"
        aria-label="Icon choices"
        className="grid min-h-0 flex-1 grid-cols-5 content-start gap-1.5 overflow-y-auto rounded-xl border bg-card p-2 sm:grid-cols-8 lg:grid-cols-10 2xl:grid-cols-12"
      >
        {choices.length === 0 ? (
          <p className="col-span-full p-2 text-xs text-muted-foreground">No icons match.</p>
        ) : null}
        {choices.map((choice) => {
          const Icon = choice.icon;
          const selected = icon === choice.name;
          return (
            <button
              key={choice.name}
              type="button"
              aria-label={`${choice.name} icon`}
              aria-pressed={selected}
              title={choice.name}
              className={cn(
                "flex aspect-square w-full min-w-0 items-center justify-center rounded-lg border border-transparent transition-colors hover:border-primary/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                colorClass(color),
                selected && "ring-2 ring-ring ring-offset-2",
                !color && "text-muted-foreground hover:text-foreground",
              )}
              onClick={() => onChange({ icon: selected ? undefined : choice.name, color })}
            >
              <Icon className="size-5" aria-hidden="true" />
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function AppearanceForm({
  title,
  label,
  buttonLabel,
  onSubmit,
  onCancel,
  error,
  initialValue = "",
  initialIcon,
  initialColor,
  onDelete,
}: {
  title: string;
  label: string;
  buttonLabel: string;
  onSubmit: (value: string, appearance: AppearanceDraft) => Promise<void> | void;
  onCancel: () => void;
  error?: string | null;
  initialValue?: string;
  initialIcon?: string | null;
  initialColor?: string | null;
  onDelete?: () => void;
}) {
  const [value, setValue] = useState(initialValue);
  const [icon, setIcon] = useState<string | undefined>(initialIcon ?? undefined);
  const [color, setColor] = useState<string | undefined>(initialColor ?? undefined);

  return (
    <FormFrame title={title} onCancel={onCancel} error={error}>
      <form
        className="flex min-h-0 flex-1 flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          if (!value.trim()) return;
          const appearance: AppearanceDraft = {};
          if (icon) appearance.icon = icon;
          if (color) appearance.color = color;
          void onSubmit(value.trim(), appearance);
        }}
      >
        <Field label={label}>
          <Input value={value} onChange={(event) => setValue(event.target.value)} />
        </Field>
        <AppearanceFields
          icon={icon}
          color={color}
          onChange={(next) => {
            setIcon(next.icon);
            setColor(next.color);
          }}
        />
        {onDelete ? <DeleteLink label="Delete group" onClick={onDelete} /> : null}
        <FormActions primaryLabel={buttonLabel} />
      </form>
    </FormFrame>
  );
}

export function DeleteGroupForm({
  groupName,
  onSubmit,
  onCancel,
  error,
}: {
  groupName?: string;
  onSubmit: (confirmation: string) => Promise<void> | void;
  onCancel: () => void;
  error?: string | null;
}) {
  const [confirmation, setConfirmation] = useState("");
  const ready = confirmation === "DELETE";

  return (
    <FormFrame title="Delete group" onCancel={onCancel} error={error}>
      <form
        className="flex min-h-0 flex-1 flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          if (ready) void onSubmit(confirmation);
        }}
      >
        <div className="shrink-0 rounded-xl border bg-card p-3 text-sm text-muted-foreground">
          <p>
            Deleting <span className="font-medium text-foreground">{groupName ?? "this group"}</span>{" "}
            hides it from everyone. Tasks and messages stay where they are.
          </p>
        </div>
        <Field label="Type DELETE to confirm">
          <Input
            value={confirmation}
            onChange={(event) => setConfirmation(event.target.value)}
            autoComplete="off"
            placeholder="DELETE"
          />
        </Field>
        <DeleteLink label="Delete group" type="submit" disabled={!ready} />
      </form>
    </FormFrame>
  );
}

export function InviteForm({
  groupName,
  onSubmit,
  onCancel,
  error,
}: {
  groupName?: string;
  onSubmit: (email: string) => Promise<void> | void;
  onCancel: () => void;
  error?: string | null;
}) {
  const [email, setEmail] = useState("");
  return (
    <FormFrame title="Invite to group" onCancel={onCancel} error={error}>
      <form
        className="flex min-h-0 flex-1 flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          if (email.trim()) void onSubmit(email.trim());
        }}
      >
        <div className="shrink-0 rounded-xl border bg-card p-3">
          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
            Inviting to
          </p>
          <p className="font-medium">{groupName ?? "a group"}</p>
        </div>
        <Field label="Email">
          <Input
            type="email"
            required
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="friend@example.com"
          />
        </Field>
        <p className="shrink-0 text-xs text-muted-foreground">
          They’ll see the invitation when they sign in and can join from there.
        </p>
        <FormActions primaryLabel="Send invite" />
      </form>
    </FormFrame>
  );
}

export function ResourceForm({
  onSubmit,
  onCancel,
  error,
}: {
  onSubmit: (title: string, quantity: number) => Promise<void> | void;
  onCancel: () => void;
  error?: string | null;
}) {
  const [title, setTitle] = useState("");
  const [quantity, setQuantity] = useState("0");
  return (
    <FormFrame title="New resource" onCancel={onCancel} error={error}>
      <form
        className="flex min-h-0 flex-1 flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          if (title.trim()) void onSubmit(title.trim(), Number(quantity) || 0);
        }}
      >
        <Field label="Title">
          <Input value={title} onChange={(event) => setTitle(event.target.value)} />
        </Field>
        <Field label="Quantity">
          <Input
            type="number"
            value={quantity}
            onChange={(event) => setQuantity(event.target.value)}
          />
        </Field>
        <FormActions primaryLabel="Create resource" />
      </form>
    </FormFrame>
  );
}

export function RoutingForm({
  onSubmit,
  onCancel,
  error,
}: {
  onSubmit: (name: string, cadence: "daily" | "weekly" | "monthly", title: string) => Promise<void> | void;
  onCancel: () => void;
  error?: string | null;
}) {
  const [name, setName] = useState("");
  const [cadence, setCadence] = useState<"daily" | "weekly" | "monthly">("daily");
  const [title, setTitle] = useState("");
  return (
    <FormFrame title="New routing" onCancel={onCancel} error={error}>
      <form
        className="flex min-h-0 flex-1 flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          if (name.trim() && title.trim()) void onSubmit(name.trim(), cadence, title.trim());
        }}
      >
        <Field label="Name">
          <Input value={name} onChange={(event) => setName(event.target.value)} />
        </Field>
        <Field label="Cadence">
          <select
            className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-base sm:text-sm"
            value={cadence}
            onChange={(event) =>
              setCadence(event.target.value as "daily" | "weekly" | "monthly")
            }
          >
            <option value="daily">Daily</option>
            <option value="weekly">Weekly</option>
            <option value="monthly">Monthly</option>
          </select>
        </Field>
        <Field label="Task title">
          <Input value={title} onChange={(event) => setTitle(event.target.value)} />
        </Field>
        <FormActions primaryLabel="Create routing" />
      </form>
    </FormFrame>
  );
}

export function ProgressionForm({
  onSubmit,
  onCancel,
  error,
}: {
  onSubmit: (title: string, target: number, unit: string) => Promise<void> | void;
  onCancel: () => void;
  error?: string | null;
}) {
  const [title, setTitle] = useState("");
  const [target, setTarget] = useState("");
  const [unit, setUnit] = useState("");
  return (
    <FormFrame title="New progression" onCancel={onCancel} error={error}>
      <form
        className="flex min-h-0 flex-1 flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          const parsed = Number(target);
          if (!title.trim() || !Number.isFinite(parsed) || parsed <= 0) return;
          void onSubmit(title.trim(), parsed, unit.trim());
        }}
      >
        <Field label="Title">
          <Input value={title} onChange={(event) => setTitle(event.target.value)} />
        </Field>
        <Field label="Target">
          <Input type="number" value={target} onChange={(event) => setTarget(event.target.value)} />
        </Field>
        <Field label="Unit">
          <Input value={unit} onChange={(event) => setUnit(event.target.value)} />
        </Field>
        <FormActions primaryLabel="Create progression" />
      </form>
    </FormFrame>
  );
}

export function ProgressionLogForm({ onLog }: { onLog: (amount: number) => void }) {
  const [amount, setAmount] = useState("1");
  return (
    <form
      className="flex flex-wrap items-end gap-2"
      aria-label="Log progress"
      onSubmit={(event) => {
        event.preventDefault();
        const parsed = Number(amount);
        if (!Number.isFinite(parsed) || parsed === 0) return;
        onLog(parsed);
      }}
    >
      <Field label="Amount">
        <Input type="number" value={amount} onChange={(event) => setAmount(event.target.value)} />
      </Field>
      <Button type="submit">Log</Button>
    </form>
  );
}

export function QuestStepForm({
  tasks,
  onAdd,
}: {
  tasks: ReadonlyArray<{ id: string; title: string }>;
  onAdd: (taskId: string) => void;
}) {
  const [taskId, setTaskId] = useState(tasks[0]?.id ?? "");
  if (!tasks.length) {
    return <p className="text-sm text-muted-foreground">Create a task before adding a step.</p>;
  }
  return (
    <form
      className="flex flex-col gap-3"
      aria-label="Add quest step"
      onSubmit={(event) => {
        event.preventDefault();
        if (taskId) onAdd(taskId);
      }}
    >
      <Field label="Step task">
        <select
          className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-base sm:text-sm"
          value={taskId}
          onChange={(event) => setTaskId(event.target.value)}
        >
          {tasks.map((task) => (
            <option key={task.id} value={task.id}>
              {task.title}
            </option>
          ))}
        </select>
      </Field>
      <Button type="submit" className="self-start">
        Add step
      </Button>
    </form>
  );
}

export function ActivityControl({
  value,
  onChange,
}: {
  value: ActivityValue;
  onChange: (value: ActivityValue) => void;
}) {
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="text-sm font-medium">Activity on Tasks</legend>
      <p className="text-xs text-muted-foreground">
        Choose which activity records appear on the Tasks page. Messages always show in History.
      </p>
      <div className="flex flex-wrap gap-2">
        {(["others", "all", "none"] as const).map((option) => (
          <Button
            key={option}
            type="button"
            variant={value === option ? "default" : "outline"}
            aria-pressed={value === option}
            onClick={() => onChange(option)}
          >
            {option === "others" ? "Others" : option === "all" ? "All" : "None"}
          </Button>
        ))}
      </div>
    </fieldset>
  );
}
