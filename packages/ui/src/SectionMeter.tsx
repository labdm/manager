import { Trophy } from "lucide-react";
import { meterSummary } from "./meter";
import { cn } from "./lib/utils";
import "./sectionMeter.css";

const MILESTONE_STEPS = [25, 50, 75] as const;

/** Mobile-game-inspired progression bar: milestone tokens, a prize, clear copy. */
export function SectionMeter({
  rows,
  celebrate,
}: {
  rows: ReadonlyArray<{ id: string; type: string; done?: boolean; waiting?: boolean }>;
  celebrate?: boolean;
}) {
  const summary = meterSummary(rows);
  const complete = celebrate || summary.complete;
  const prizeUnlocked = summary.percent >= 100;

  return (
    <div className="section-meter" aria-label="Section progress">
      <div
        className="section-meter-track-row"
        role="progressbar"
        aria-valuenow={summary.done}
        aria-valuemin={0}
        aria-valuemax={summary.total}
        aria-label={summary.total ? `${summary.done} of ${summary.total} done` : "No tasks in this section yet"}
      >
        <div className="section-meter-track" aria-hidden="true">
          <div className="section-meter-fill" style={{ width: `${summary.percent}%` }}>
            <span className="section-meter-gloss" />
          </div>
          {summary.total > 0
            ? MILESTONE_STEPS.map((milestone) => {
                const reached = summary.percent >= milestone;
                return (
                  <span
                    key={`milestone-${milestone}`}
                    aria-hidden="true"
                    className={cn("section-meter-stepple", reached && "is-reached")}
                    style={{ left: `${milestone}%` }}
                  >
                    <span className="section-meter-stepple-head" />
                    <span className="section-meter-stepple-body" />
                  </span>
                );
              })
            : null}
        </div>
        <span className="section-meter-prize" data-unlocked={prizeUnlocked} aria-hidden="true">
          <Trophy className="section-meter-prize-icon" strokeWidth={2} />
        </span>
      </div>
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
