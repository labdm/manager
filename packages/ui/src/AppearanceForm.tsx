import { useDeferredValue, useState } from "react";
import { Search } from "lucide-react";
import { Input } from "./components/ui/input";
import { useIconChoices, useLucideIcon } from "./iconCatalog";
import { cn } from "./lib/utils";
import { COLOR_OPTIONS, colorClass } from "./shellFacts";

import { DeleteLink, Field, FormActions, FormFrame } from "./formPrimitives";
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
  const choices = useIconChoices(deferredQuery);
  const PreviewIcon = useLucideIcon(icon);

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

