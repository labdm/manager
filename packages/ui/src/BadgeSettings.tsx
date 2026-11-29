import { BellOff, Layers, ListChecks, MessageCircle } from "lucide-react";
import { Badge } from "./components/ui/badge";
import { Button } from "./components/ui/button";
import {
  BADGE_POLICIES,
  badgeValue,
  supportsAppBadge,
  type BadgeCounts,
  type BadgePolicy,
} from "./appBadge";

const ICONS = {
  total: Layers,
  messages: MessageCircle,
  tasks: ListChecks,
  off: BellOff,
} as const;

export function BadgeSettings({
  counts,
  policy,
  onChange,
}: {
  counts: BadgeCounts;
  policy: BadgePolicy;
  onChange: (value: BadgePolicy) => void;
}) {
  if (!supportsAppBadge()) return null;
  const shown = badgeValue(counts, policy);

  return (
    <section className="flex flex-col gap-2 rounded-xl border bg-card p-3">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="text-sm font-medium">App icon badge</h3>
          <p className="text-xs text-muted-foreground">
            One device icon can show only one number. Choose what it counts.
          </p>
        </div>
        <Badge variant="secondary" aria-label={`Badge preview ${shown}`}>
          {shown}
        </Badge>
      </div>
      <div role="group" aria-label="App icon badge" className="grid grid-cols-2 gap-2">
        {BADGE_POLICIES.map((option) => {
          const Icon = ICONS[option.id];
          const active = option.id === policy;
          return (
            <Button
              key={option.id}
              type="button"
              variant={active ? "secondary" : "outline"}
              aria-pressed={active}
              className="flex h-auto min-h-14 flex-col items-start gap-0.5 px-3 py-2 text-left"
              onClick={() => onChange(option.id)}
            >
              <span className="flex items-center gap-1.5 text-sm font-medium">
                <Icon aria-hidden="true" className="size-3.5" />
                {option.label}
              </span>
              <span className="text-[0.68rem] font-normal text-muted-foreground">{option.description}</span>
            </Button>
          );
        })}
      </div>
      <p className="text-[0.68rem] text-muted-foreground">
        Messages {counts.messages} · New tasks {counts.tasks}
      </p>
    </section>
  );
}
