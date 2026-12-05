import { SWIPE_ACTION_OPTIONS, useSwipeActions, type SwipeSide } from "./rowSwipe";

/** Chooses the action revealed by a left swipe and by a right swipe. */
export function SwipeSettings() {
  const { left, right, setSide } = useSwipeActions();

  function control(side: SwipeSide, label: string, value: typeof left) {
    return (
      <label className="flex items-center gap-2 text-sm" htmlFor={`swipe-${side}`}>
        <span className="min-w-0 flex-1">{label}</span>
        <select
          id={`swipe-${side}`}
          className="h-9 rounded-md border border-input bg-background px-2 text-base sm:text-sm"
          value={value}
          onChange={(event) => setSide(side, event.target.value as typeof value)}
        >
          {SWIPE_ACTION_OPTIONS.map((option) => (
            <option key={option.id} value={option.id}>
              {option.label}
            </option>
          ))}
        </select>
      </label>
    );
  }

  return (
    <section className="flex flex-col gap-3 rounded-xl border bg-card p-3" aria-label="Swipe actions">
      <div>
        <h3 className="text-sm font-medium">Swipe actions</h3>
        <p className="text-xs text-muted-foreground">
          Swipe a row to reveal an action. It snaps open, and a tap runs it. Delete always asks first.
          A message can only be edited. Questions, invites, progressions, and quests keep their own buttons.
        </p>
      </div>
      {control("right", "Swipe right", right)}
      {control("left", "Swipe left", left)}
    </section>
  );
}
