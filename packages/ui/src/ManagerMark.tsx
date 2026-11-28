export function ManagerMark({ className }: { className?: string }) {
  return (
    <span className={className ?? "inline-flex items-center gap-2"}>
      <svg
        aria-hidden="true"
        viewBox="0 0 24 24"
        className="size-5 shrink-0"
        fill="none"
      >
        <rect x="2.5" y="2.5" width="19" height="19" rx="6" className="fill-primary/12 stroke-primary/30" />
        <path
          d="M7.25 15.75V8.25h1.9l2.85 4.15 2.85-4.15h1.9v7.5h-1.85v-4.35l-2.9 4.2-2.9-4.2v4.35z"
          className="fill-primary"
        />
      </svg>
      <span className="text-sm font-semibold tracking-tight text-foreground">Manager</span>
    </span>
  );
}
