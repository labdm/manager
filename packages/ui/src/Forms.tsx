import { useState, type FormEvent, type ReactNode } from "react";
import { ArrowLeft } from "lucide-react";
import { Button } from "./components/ui/button";
import { Input } from "./components/ui/input";
import { iconChoices } from "./iconCatalog";
import { COLOR_OPTIONS, colorClass } from "./shellFacts";
import type { ActivityValue, TaskFormDraft } from "./shellTypes";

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
      className="nav-clearance flex h-full flex-col gap-4 overflow-y-auto p-4"
      aria-label={title}
    >
      <div className="flex items-center gap-2">
        <Button type="button" variant="ghost" size="icon" aria-label="Back" onClick={onCancel}>
          <ArrowLeft aria-hidden="true" />
        </Button>
        <h2 className="text-lg font-semibold">{title}</h2>
      </div>
      {error ? (
        <p role="alert" className="rounded-md bg-destructive/10 p-2 text-sm text-destructive">
          {error}
        </p>
      ) : null}
      {children}
    </section>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="flex flex-col gap-1 text-sm font-medium">
      {label}
      {children}
    </label>
  );
}

export function emptyTaskDraft(): TaskFormDraft {
  return {
    title: "",
    plannedDay: "",
    series: "none",
    cadence: "daily",
    routine: "none",
    every: 2,
    everyUnit: "weeks",
    waiting: false,
    waitingReason: "",
    remindAt: "",
    remindTime: "",
  };
}

export function TaskForm({
  onSubmit,
  onCancel,
  error,
  initialDraft,
  editing = false,
  onDelete,
}: {
  onSubmit: (draft: TaskFormDraft) => Promise<void> | void;
  onCancel: () => void;
  error?: string | null;
  initialDraft?: TaskFormDraft;
  editing?: boolean;
  onDelete?: () => void;
}) {
  const [draft, setDraft] = useState<TaskFormDraft>(initialDraft ?? emptyTaskDraft());
  const [pending, setPending] = useState(false);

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
    <FormFrame title={editing ? "Edit task" : "New task"} onCancel={onCancel} error={error}>
      <form onSubmit={(event) => void submit(event)} className="flex flex-col gap-4">
        <Field label="Title">
          <Input
            value={draft.title}
            onChange={(event) => setDraft({ ...draft, title: event.target.value })}
            placeholder="What needs doing?"
          />
        </Field>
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
                  setDraft({ ...draft, everyUnit: event.target.value as TaskFormDraft["everyUnit"] })
                }
              >
                <option value="days">days</option>
                <option value="weeks">weeks</option>
              </select>
            </Field>
          </div>
        ) : null}
        <label className="flex items-center gap-2 text-sm">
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
        <div className="flex flex-wrap gap-2">
          <Button type="submit" disabled={pending}>
            {editing ? "Save task" : "Create task"}
          </Button>
          {onDelete ? (
            <Button type="button" variant="destructive" onClick={onDelete}>
              Delete task
            </Button>
          ) : null}
        </div>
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
  editing = false,
}: {
  onSubmit: (title: string, body: string) => Promise<void> | void;
  onCancel: () => void;
  error?: string | null;
  initialTitle?: string;
  initialBody?: string;
  editing?: boolean;
}) {
  const [title, setTitle] = useState(initialTitle);
  const [body, setBody] = useState(initialBody);

  return (
    <FormFrame title={editing ? "Edit message" : "New message"} onCancel={onCancel} error={error}>
      <form
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          if (title.trim()) void onSubmit(title.trim(), body.trim());
        }}
      >
        <Field label="Title">
          <Input value={title} onChange={(event) => setTitle(event.target.value)} />
        </Field>
        <Field label="Body">
          <Input value={body} onChange={(event) => setBody(event.target.value)} />
        </Field>
        <Button type="submit">{editing ? "Save message" : "Send message"}</Button>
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
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          if (value.trim()) void onSubmit(value.trim());
        }}
      >
        <Field label={label}>
          <Input value={value} onChange={(event) => setValue(event.target.value)} />
        </Field>
        <Button type="submit">{buttonLabel}</Button>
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
  const choices = iconChoices(query).slice(0, 48);

  return (
    <div className="flex flex-col gap-3">
      <Field label="Icon">
        <Input
          aria-label="Search icons"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search icons"
        />
      </Field>
      <div
        role="group"
        aria-label="Icon choices"
        className="grid max-h-32 grid-cols-6 gap-1 overflow-y-auto rounded-lg border bg-card p-2"
      >
        {choices.length === 0 ? (
          <p className="col-span-full p-2 text-xs text-muted-foreground">No icons match.</p>
        ) : null}
        {choices.map((choice) => {
          const Icon = choice.icon;
          const selected = icon === choice.name;
          return (
            <Button
              key={choice.name}
              type="button"
              size="icon"
              variant={selected ? "secondary" : "ghost"}
              aria-label={`${choice.name} icon`}
              aria-pressed={selected}
              title={choice.name}
              onClick={() => onChange({ icon: selected ? undefined : choice.name, color })}
            >
              <Icon aria-hidden="true" />
            </Button>
          );
        })}
      </div>
      <div className="flex flex-col gap-1">
        <span className="text-sm font-medium">Color</span>
        <div role="group" aria-label="Color choices" className="flex flex-wrap gap-2">
          <button
            type="button"
            aria-label="Default color"
            aria-pressed={!color}
            className={`size-7 rounded-full border border-dashed text-[10px] font-semibold ${!color ? "ring-2 ring-ring ring-offset-2" : ""}`}
            onClick={() => onChange({ icon, color: undefined })}
          >
            Default
          </button>
          {COLOR_OPTIONS.map((option) => (
            <button
              key={option.id}
              type="button"
              aria-label={option.label}
              aria-pressed={color === option.id}
              title={option.label}
              className={`size-7 rounded-full border-2 ${colorClass(option.id)} ${color === option.id ? "ring-2 ring-ring ring-offset-2" : ""}`}
              onClick={() => onChange({ icon, color: option.id })}
            />
          ))}
        </div>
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
        className="flex flex-col gap-4"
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
        <AppearanceFields icon={icon} color={color} onChange={(next) => {
          setIcon(next.icon);
          setColor(next.color);
        }} />
        <div className="flex flex-wrap gap-2">
          <Button type="submit">{buttonLabel}</Button>
          {onDelete ? (
            <Button type="button" variant="destructive" onClick={onDelete}>
              Delete group
            </Button>
          ) : null}
        </div>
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
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          if (ready) void onSubmit(confirmation);
        }}
      >
        <div className="rounded-xl border bg-card p-3 text-sm text-muted-foreground">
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
        <Button type="submit" variant="destructive" disabled={!ready}>
          Delete group
        </Button>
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
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          if (email.trim()) void onSubmit(email.trim());
        }}
      >
        <div className="rounded-xl border bg-card p-3">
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
        <p className="text-xs text-muted-foreground">
          They’ll see the invitation when they sign in and can join from there.
        </p>
        <Button type="submit">Send invite</Button>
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
        className="flex flex-col gap-4"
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
        <Button type="submit">Create resource</Button>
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
        className="flex flex-col gap-4"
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
        <Button type="submit">Create routing</Button>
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
        className="flex flex-col gap-4"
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
        <Button type="submit">Create progression</Button>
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
