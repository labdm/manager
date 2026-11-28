export type MeterState = "done" | "waiting" | "open";

export type MeterSegment = {
  id: string;
  state: MeterState;
};

/** Visual left-to-right order of a section meter: done, then waiting, then open. */
const METER_STATE_ORDER: Record<MeterState, number> = {
  done: 0,
  waiting: 1,
  open: 2,
};

function stateRank(state: MeterState): number {
  return METER_STATE_ORDER[state];
}

/**
 * One segment per task. Messages and other rows are not progress. Waiting still counts.
 * Segments are ordered deterministically left-to-right (done, waiting, open) so the
 * progress bar never fills right-to-left regardless of the incoming row order.
 */
export function meterSegments(
  rows: ReadonlyArray<{ id: string; type: string; done?: boolean; waiting?: boolean }>,
): MeterSegment[] {
  const segments: MeterSegment[] = rows
    .filter((row) => row.type === "task")
    .map((row) => ({
      id: row.id,
      state: row.done ? "done" : row.waiting ? "waiting" : "open",
    }));
  return segments.sort((a, b) => stateRank(a.state) - stateRank(b.state));
}

export function sectionComplete(segments: readonly MeterSegment[]): boolean {
  return segments.length > 0 && segments.every((segment) => segment.state === "done");
}

export type MeterSummary = {
  done: number;
  waiting: number;
  open: number;
  total: number;
  /** Fill percentage, 0..100. */
  percent: number;
  complete: boolean;
};

/**
 * Aggregated section progress. Segments come back ordered left-to-right (done, waiting,
 * open). `target` is an optional completion goal; it defaults to the task count.
 */
export function meterSummary(
  rows: ReadonlyArray<{ id: string; type: string; done?: boolean; waiting?: boolean }>,
  target?: number,
): MeterSummary {
  const segments = meterSegments(rows);
  const done = segments.filter((segment) => segment.state === "done").length;
  const waiting = segments.filter((segment) => segment.state === "waiting").length;
  const open = segments.filter((segment) => segment.state === "open").length;
  const total = segments.length;
  const effectiveTarget =
    typeof target === "number" && Number.isFinite(target) && target > 0 ? target : total;
  const percent = effectiveTarget > 0 ? Math.min(100, Math.round((done / effectiveTarget) * 100)) : 0;
  const complete = total > 0 && done >= effectiveTarget;
  return { done, waiting, open, total, percent, complete };
}
