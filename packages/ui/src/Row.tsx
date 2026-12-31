import { useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import {
  AlertCircle,
  CalendarDays,
  CalendarRange,
  Check,
  CircleHelp,
  Flag,
  ListChecks,
  Mail,
  MessageCircle,
  Repeat,
  Sun,
  Swords,
  Timer,
  Users,
  ChartNoAxesColumn,
} from "lucide-react";
import { Badge } from "./components/ui/badge";
import { Button } from "./components/ui/button";
import { useLucideIcon } from "./iconCatalog";
import { cn } from "./lib/utils";
import {
  dragOffset,
  offsetForSide,
  settledSide,
  swipeActionLabel,
  type SwipeAction,
  type SwipeSide,
} from "./rowSwipe";
import { colorClass } from "./shellFacts";
import type { FeedRow, RowType } from "./shellTypes";
import "./rowGame.css";

const TYPE_ICONS: Record<RowType, typeof ListChecks> = {
  task: ListChecks,
  message: MessageCircle,
  question: CircleHelp,
  invite: Mail,
  progression: ChartNoAxesColumn,
  quest: Flag,
};

const ROUTINE_ICONS = {
  none: Swords,
  daily: Sun,
  weekly: CalendarDays,
  monthly: CalendarRange,
  interval: Repeat,
} as const;

export interface ProductRowProps {
  row: FeedRow;
  selected: boolean;
  onOpen: () => void;
  onAction: () => void;
  onSecondary?: () => void;
  celebrating?: boolean;
  /** Actions this row may reveal. A null side does not move. */
  swipe?: { left: SwipeAction | null; right: SwipeAction | null };
  revealed?: SwipeSide | null;
  onReveal?: (side: SwipeSide | null) => void;
  onSwipeAction?: (action: SwipeAction) => void;
}

/** The only board row. A stored `card` hint is ignored. */
export function ProductRow({
  row,
  selected,
  onOpen,
  onAction,
  onSecondary,
  celebrating,
  swipe,
  revealed = null,
  onReveal,
  onSwipeAction,
}: ProductRowProps) {
  const TypeIcon = TYPE_ICONS[row.type];
  const RoutineIcon =
    row.type === "task"
      ? ROUTINE_ICONS[(row.routineKind as keyof typeof ROUTINE_ICONS) ?? "none"] ?? Swords
      : null;
  const categoryIcon = useLucideIcon(row.categoryIcon);
  const CategoryIcon = row.categoryIcon ? categoryIcon : null;
  const settled = row.type === "task" && row.done && !row.waiting;
  const activeTask = row.type === "task" && !row.done && !row.waiting;
  const canRight = Boolean(swipe?.right);
  const canLeft = Boolean(swipe?.left);
  const swipeEnabled = canRight || canLeft;
  const [drag, setDrag] = useState<number | null>(null);
  const dragRef = useRef<number | null>(null);
  const gesture = useRef<{
    pointerId: number;
    x: number;
    y: number;
    origin: number;
    locked: boolean | null;
  } | null>(null);
  const suppressClick = useRef(false);
  const shown = drag ?? offsetForSide(revealed);

  function setDragOffset(next: number | null) {
    dragRef.current = next;
    setDrag(next);
  }

  function onPointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    if (!swipeEnabled) return;
    const target = event.target as HTMLElement | null;
    if (target?.closest("button, a, input, textarea, select")) return;
    gesture.current = {
      pointerId: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      origin: shown,
      locked: null,
    };
    event.stopPropagation();
  }

  function onPointerMove(event: ReactPointerEvent<HTMLDivElement>) {
    const active = gesture.current;
    if (!active || event.pointerId !== active.pointerId) return;
    const dx = event.clientX - active.x;
    const dy = event.clientY - active.y;
    if (active.locked === null) {
      if (Math.abs(dx) < 10 && Math.abs(dy) < 10) return;
      active.locked = Math.abs(dx) > Math.abs(dy);
      if (!active.locked) {
        gesture.current = null;
        return;
      }
      event.currentTarget.setPointerCapture(event.pointerId);
    }
    setDragOffset(dragOffset(active.origin + dx, canRight, canLeft));
  }

  function finishPointer(event: ReactPointerEvent<HTMLDivElement>) {
    const active = gesture.current;
    if (!active || event.pointerId !== active.pointerId) return;
    const locked = active.locked;
    gesture.current = null;
    event.stopPropagation();
    if (locked !== true) {
      setDragOffset(null);
      return;
    }
    suppressClick.current = true;
    const side = settledSide(dragRef.current ?? shown, canRight, canLeft);
    setDragOffset(null);
    onReveal?.(side);
  }

  function onRowClick() {
    if (suppressClick.current) {
      suppressClick.current = false;
      return;
    }
    if (revealed) {
      onReveal?.(null);
      return;
    }
    onOpen();
  }

  function revealButton(side: SwipeSide, action: SwipeAction | null) {
    if (!action) return null;
    const exposed = side === "right" ? shown > 8 : shown < -8;
    // Keep the other action out of the row. The card fill is translucent, so a
    // button left underneath shows through the title.
    if (!exposed) return null;
    const label = swipeActionLabel(action, row);
    return (
      <div className={cn("row-swipe-action", side === "right" ? "row-swipe-action-right" : "row-swipe-action-left")}>
        <button
          type="button"
          className={cn("row-swipe-button", `row-swipe-${action}`)}
          aria-label={`${label} ${row.title}`}
          aria-hidden={exposed ? undefined : true}
          tabIndex={exposed ? 0 : -1}
          style={{ pointerEvents: exposed ? "auto" : "none" }}
          onClick={(event) => {
            event.stopPropagation();
            onSwipeAction?.(action);
          }}
        >
          {label}
        </button>
      </div>
    );
  }

  return (
    <li className={cn("row-swipe list-none min-w-0", swipeEnabled && "row-swipe-enabled")} data-revealed={revealed ?? "closed"}>
      {revealButton("right", swipe?.right ?? null)}
      {revealButton("left", swipe?.left ?? null)}
      <div
        role="button"
        tabIndex={0}
        aria-label={`Open ${row.title}`}
        aria-current={selected ? "true" : undefined}
        data-dragging={drag !== null ? "true" : undefined}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={finishPointer}
        onPointerCancel={finishPointer}
        onClick={onRowClick}
        onKeyDown={(event) => {
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            onOpen();
          }
        }}
        style={{ transform: `translate3d(${shown}px, 0, 0)` }}
        className={cn(
          "row-swipe-face relative z-[1] flex min-w-0 w-full items-start gap-2 overflow-hidden rounded-xl border border-border bg-card p-3 text-left shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
          !settled && "hover:bg-accent/40",
          selected && "border-primary bg-accent/50",
          row.waiting && "bg-muted/70 text-muted-foreground",
          celebrating && !row.waiting && "task-complete",
          activeTask && "task-active",
          settled && "task-settled",
        )}
      >
        {row.isNew ? <Badge aria-label="New">NEW</Badge> : null}
        {CategoryIcon ? (
          <span
            className={cn(
              "flex size-6 shrink-0 items-center justify-center rounded",
              colorClass(row.categoryColor)
            )}
          >
            <CategoryIcon className="size-4" aria-hidden="true" />
          </span>
        ) : null}
        <span className="flex size-6 shrink-0 items-center justify-center text-muted-foreground">
          {RoutineIcon ? <RoutineIcon className="size-4" aria-hidden="true" /> : <TypeIcon className="size-4" aria-hidden="true" />}
          <span className="sr-only">{row.routineKind ?? row.type}</span>
        </span>
        {row.progress ? (
          <span className="shrink-0 self-center text-xs font-medium tabular-nums text-muted-foreground">
            {row.progress}
          </span>
        ) : null}

        <span className="min-w-0 flex-1">
          <span className="block line-clamp-2 break-words text-sm font-medium text-foreground">
            {row.title}
            {row.questMark ? <span className="ml-1 text-destructive">!</span> : null}
          </span>
          {row.body ? (
            <span className="mt-0.5 block truncate text-xs text-muted-foreground">{row.body}</span>
          ) : null}
          {row.hint ? <span className="mt-0.5 block truncate text-xs text-muted-foreground">{row.hint}</span> : null}
          {row.countdown ? (
            <span
              className={cn(
                "mt-1 inline-flex w-fit items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-medium tabular-nums",
                row.countdown.tone === "overdue"
                  ? "border-destructive/40 bg-destructive/10 text-destructive"
                  : row.countdown.tone === "soon"
                    ? "border-amber-300 bg-amber-100 text-amber-700"
                    : "border-border bg-muted text-muted-foreground",
              )}
              title={row.countdown.fullDate ?? undefined}
            >
              {row.countdown.tone === "overdue" ? (
                <AlertCircle className="size-3" aria-hidden="true" />
              ) : (
                <Timer className="size-3" aria-hidden="true" />
              )}
              <span>{row.countdown.text}</span>
            </span>
          ) : null}
          {row.dueText ? <span className="mt-1 block text-xs text-muted-foreground">{row.dueText}</span> : null}
        </span>

        <span className={cn("flex shrink-0 flex-col items-end gap-1", settled && "self-stretch")}>
          {row.action ? (
            row.type === "task" ? (
              <button
                type="button"
                aria-pressed={Boolean(row.done)}
                disabled={row.waiting}
                className={cn("task-claim", row.waiting && "task-claim-waiting")}
                onClick={(event) => {
                  event.stopPropagation();
                  if (!row.waiting) onAction();
                }}
              >
                {row.action}
              </button>
            ) : (
              <Button
                type="button"
                size="sm"
                variant="secondary"
                onClick={(event) => {
                  event.stopPropagation();
                  onAction();
                }}
              >
                {row.action}
              </Button>
            )
          ) : null}
          {onSecondary ? (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={(event) => {
                event.stopPropagation();
                onSecondary();
              }}
            >
              Decline
            </Button>
          ) : null}
          {row.groupMark ? (
            <span className="flex items-center gap-1 text-xs text-muted-foreground">
              <Users className="size-3.5" aria-hidden="true" />
              <span className="sr-only">Group</span>
            </span>
          ) : null}
          {row.resourceDelta ? (
            <Badge variant="outline" className="tabular-nums">
              {row.resourceDelta}
            </Badge>
          ) : null}
          {settled ? (
            <span className={cn("task-stamp", celebrating && "task-stamp-in")} role="img" aria-label="Completed">
              <Check className="size-6 sm:size-7" strokeWidth={3} aria-hidden="true" />
              <span className="sr-only">Completed</span>
            </span>
          ) : null}
        </span>
      </div>
    </li>
  );
}
