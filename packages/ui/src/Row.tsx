import {
  AlertCircle,
  Calendar,
  CalendarDays,
  CalendarRange,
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
import { resolveLucideIcon } from "./iconCatalog";
import { cn } from "./lib/utils";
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
}

/** The only board row. A stored `card` hint is ignored. */
export function ProductRow({ row, selected, onOpen, onAction, onSecondary, celebrating }: ProductRowProps) {
  const TypeIcon = TYPE_ICONS[row.type];
  const RoutineIcon =
    row.type === "task"
      ? ROUTINE_ICONS[(row.routineKind as keyof typeof ROUTINE_ICONS) ?? "none"] ?? Swords
      : null;
  const CategoryIcon = row.categoryIcon ? resolveLucideIcon(row.categoryIcon) : null;
  const settled = row.type === "task" && row.done && !row.waiting;
  const activeTask = row.type === "task" && !row.done && !row.waiting;

  return (
    <li className="list-none min-w-0">
      <div
        role="button"
        tabIndex={0}
        aria-label={`Open ${row.title}`}
        aria-current={selected ? "true" : undefined}
        onClick={onOpen}
        onKeyDown={(event) => {
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            onOpen();
          }
        }}
        className={cn(
          "relative flex min-w-0 w-full items-start gap-2 overflow-hidden rounded-xl border border-border bg-card p-3 text-left shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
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
          {row.plannedLabel ? (
            <span className="mt-1 flex items-center gap-1 text-xs text-muted-foreground">
              <Calendar className="size-3 shrink-0" aria-hidden="true" />
              <span className="min-w-0">{row.plannedLabel}</span>
            </span>
          ) : null}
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

        <span className="flex shrink-0 flex-col items-end gap-1">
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
        </span>
        {row.type === "task" && row.done ? (
          <span
            className={cn("task-medal", celebrating && "task-medal-stamp")}
            role="img"
            aria-label="Completed"
          >
            <svg width="40" height="40" viewBox="0 0 40 40" aria-hidden="true" focusable="false">
              <defs>
                <radialGradient id="medalSheen" cx="30%" cy="25%" r="70%">
                  <stop offset="0%" stopColor="rgba(255,255,255,0.9)" />
                  <stop offset="60%" stopColor="rgba(251,191,36,0.4)" />
                  <stop offset="100%" stopColor="rgba(217,119,6,0.9)" />
                </radialGradient>
              </defs>
              {/* sparkle rays */}
              <g stroke="rgba(251,191,36,0.9)" strokeWidth="1.5" strokeLinecap="round">
                <line x1="20" y1="2" x2="20" y2="7" />
                <line x1="20" y1="33" x2="20" y2="38" />
                <line x1="2" y1="20" x2="7" y2="20" />
                <line x1="33" y1="20" x2="38" y2="20" />
                <line x1="6" y1="6" x2="9.5" y2="9.5" />
                <line x1="30.5" y1="30.5" x2="34" y2="34" />
                <line x1="6" y1="34" x2="9.5" y2="30.5" />
                <line x1="30.5" y1="9.5" x2="34" y2="6" />
              </g>
              {/* medal disc */}
              <circle cx="20" cy="20" r="12" fill="url(#medalSheen)" stroke="#b45309" strokeWidth="2" />
              <circle cx="20" cy="20" r="9" fill="none" stroke="rgba(255,255,255,0.6)" strokeWidth="1" />
              <text x="20" y="24" textAnchor="middle" fontSize="12" fontWeight="700" fill="#78350f">✓</text>
            </svg>
            <span className="sr-only">Completed</span>
          </span>
        ) : null}
      </div>
    </li>
  );
}
