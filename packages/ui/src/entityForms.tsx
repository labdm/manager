import { useState } from "react";
import { Input } from "./components/ui/input";

import { DeleteLink, Field, FormActions, FormFrame } from "./formPrimitives";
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

