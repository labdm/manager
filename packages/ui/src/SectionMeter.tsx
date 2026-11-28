import { Trophy } from "lucide-react";
import { meterSummary } from "./meter";
import { cn } from "./lib/utils";

const MILESTONE_STEPS = [25, 50, 75] as const;

/** Mobile-game-inspired progression bar: smooth fill, milestone markers, clear copy. */
export function SectionMeter({
  rows,
  celebrate,
}: {
  rows: ReadonlyArray<{ id: string; type: string; done?: boolean; waiting?: boolean }>;
  celebrate?: boolean;
}) {
  const summary = meterSummary(rows);
  const complete = celebrate || summary.complete;

  return (
    <div className="flex flex-col gap-2" aria-label="Section progress">
      {summary.total > 0 ? (
        <div
          className="relative h-3 w-full"
          role="progressbar"
          aria-valuenow={summary.done}
          aria-valuemin={0}
          aria-valuemax={summary.total}
          aria-label={`${summary.done} of ${summary.total} done`}
        >
          <div className="absolute inset-0 rounded-full bg-muted" aria-hidden="true" />
          <div
            className="absolute left-0 top-0 h-full rounded-full bg-gradient-to-r from-primary via-primary to-sky-400 transition-[width] duration-500 ease-out"
            style={{ width: `${summary.percent}%` }}
          >
            <span className="absolute inset-x-0 top-0 h-1/2 rounded-t-full bg-white/25" aria-hidden="true" />
          </div>
          {MILESTONE_STEPS.map((milestone) => {
            const reached = summary.percent >= milestone;
            return (
              <span
                key={`milestone-${milestone}`}
                aria-hidden="true"
                className={cn(
                  "absolute top-1/2 h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full transition-colors",
                  reached ? "bg-amber-400" : "bg-muted-foreground/30",
                )}
                style={{ left: `${milestone}%` }}
              />
            );
          })}
          <span
            aria-hidden="true"
            className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2"
            style={{ left: "100%" }}
          >
            <Trophy
              className={cn(
                "size-3.5 transition-colors",
                summary.percent >= 100 ? "text-amber-400" : "text-muted-foreground/40",
              )}
            />
          </span>
        </div>
      ) : (
        <div className="h-3 w-full rounded-full bg-muted" />
      )}
      <p className="text-xs text-muted-foreground">
        {summary.total ? `${summary.done} of ${summary.total}` : "No tasks in this section yet."}
        {summary.waiting > 0 ? ` · ${summary.waiting} waiting` : ""}
      </p>
      {complete ? (
        <p role="status" className="text-sm font-medium text-primary">
          Section complete
        </p>
      ) : null}
    </div>
  );
}
