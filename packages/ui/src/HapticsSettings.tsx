import { useState } from "react";
import { Button } from "./components/ui/button";
import {
  HAPTIC_INTERACTIONS,
  HAPTIC_PATTERNS,
  readHapticPattern,
  triggerFeedback,
  writeHapticPattern,
  type HapticInteraction,
  type HapticPatternId,
} from "./feedback";

export function HapticsSettings() {
  const [patterns, setPatterns] = useState<Record<HapticInteraction, HapticPatternId>>(() => {
    const initial = {} as Record<HapticInteraction, HapticPatternId>;
    for (const interaction of HAPTIC_INTERACTIONS) {
      initial[interaction.id] = readHapticPattern(interaction.id);
    }
    return initial;
  });

  return (
    <section className="flex flex-col gap-3 rounded-xl border bg-card p-3">
      <div>
        <h3 className="text-sm font-medium">Haptics</h3>
        <p className="text-xs text-muted-foreground">
          Choose a vibration pattern for each interaction. This section only appears on devices that support vibration.
        </p>
      </div>
      <div className="flex flex-col gap-2">
        {HAPTIC_INTERACTIONS.map((interaction) => {
          const value = patterns[interaction.id];
          return (
            <div key={interaction.id} className="flex items-center gap-2 text-sm">
              <label className="min-w-0 flex-1" htmlFor={`haptic-${interaction.id}`}>
                {interaction.label}
              </label>
              <select
                id={`haptic-${interaction.id}`}
                className="h-9 rounded-md border border-input bg-background px-2 text-base sm:text-sm"
                value={value}
                onChange={(event) => {
                  const next = event.target.value as HapticPatternId;
                  writeHapticPattern(interaction.id, next);
                  setPatterns((previous) => ({ ...previous, [interaction.id]: next }));
                }}
              >
                {HAPTIC_PATTERNS.map((pattern) => (
                  <option key={pattern.id} value={pattern.id}>
                    {pattern.label}
                  </option>
                ))}
              </select>
              <Button
                type="button"
                variant="outline"
                size="sm"
                aria-label={`Test ${interaction.label} haptic`}
                onClick={() => triggerFeedback(interaction.id)}
              >
                Test
              </Button>
            </div>
          );
        })}
      </div>
    </section>
  );
}
