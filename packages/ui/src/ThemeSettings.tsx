import { Monitor, Moon, Sun } from "lucide-react";
import { Button } from "./components/ui/button";
import { cn } from "./lib/utils";
import { THEME_PREFERENCES, type ResolvedTheme, type ThemePreference } from "./theme";

const ICONS = {
  system: Monitor,
  light: Sun,
  dark: Moon,
} as const;

export function ThemeSettings({
  preference,
  resolved,
  onChange,
}: {
  preference: ThemePreference;
  resolved: ResolvedTheme;
  onChange: (value: ThemePreference) => void;
}) {
  return (
    <section className="flex flex-col gap-2 rounded-xl border bg-card p-3">
      <div>
        <h3 className="text-sm font-medium">Theme</h3>
        <p className="text-xs text-muted-foreground">
          System follows your device. Currently showing {resolved} mode.
        </p>
      </div>
      <div role="group" aria-label="Theme" className="grid grid-cols-3 gap-2">
        {THEME_PREFERENCES.map((option) => {
          const Icon = ICONS[option.id];
          const active = preference === option.id;
          return (
            <Button
              key={option.id}
              type="button"
              variant={active ? "default" : "outline"}
              aria-pressed={active}
              title={option.description}
              className={cn("flex-col gap-1 whitespace-normal py-2 text-xs", active ? "" : "text-muted-foreground")}
              onClick={() => onChange(option.id)}
            >
              <Icon aria-hidden="true" />
              {option.label}
            </Button>
          );
        })}
      </div>
    </section>
  );
}
