import {
  Component,
  Fragment,
  useEffect,
  useState,
  type ErrorInfo,
  type ReactNode,
} from "react";

export function errorMessage(caught: unknown, fallback: string): string {
  if (caught instanceof Error && caught.message) return caught.message;
  if (typeof caught === "string" && caught.trim()) return caught;
  return fallback;
}

const RAW_ERROR_PATTERNS = [
  /^\[CONVEX /i,
  /server error called by client/i,
  /called by client/i,
  /request id/i,
  /uncaught error/i,
];

const FRIENDLY_ERRORS: ReadonlyArray<[string, string]> = [
  ["Default group cannot be shared", "Your Personal group is private. Create a group to invite people."],
  ["Invalid email", "Enter a valid email address."],
  ["Invite permission required", "You don’t have permission to invite people to this group."],
  ["Invite already answered", "That invite was already answered."],
  ["Group not found", "That group is no longer available. Refresh and try again."],
  ["Group write denied", "You don’t have permission to change this group."],
  ["Default group cannot be deleted", "Your Personal group can’t be deleted."],
];

function safeMessage(caught: unknown): string | null {
  if (!caught || typeof caught !== "object") return null;
  const data = (caught as { data?: unknown }).data;
  if (typeof data === "string" && data.trim()) return data.trim();
  if (data && typeof data === "object") {
    const message = (data as { message?: unknown }).message;
    if (typeof message === "string" && message.trim()) return message.trim();
  }
  return null;
}

/** User-facing copy. Raw transport errors stay in the console, not on screen. */
export function friendlyError(caught: unknown, fallback: string): string {
  const raw = errorMessage(caught, fallback).trim();
  const messages = [safeMessage(caught), raw]
    .filter((message): message is string => Boolean(message))
    .map((message) => message.replace(/uncaught error:\s*/gi, "").trim());

  for (const message of messages) {
    for (const [needle, friendly] of FRIENDLY_ERRORS) {
      if (message.includes(needle)) return friendly;
    }
    const calendar = message.match(
      /An? (?:visit|lesson|meeting|appointment) belongs on the calendar, not in tasks\./,
    );
    if (calendar) return calendar[0];
  }

  const clean = messages.at(-1) ?? fallback;
  if (RAW_ERROR_PATTERNS.some((pattern) => pattern.test(clean))) return fallback;
  if (clean.length > 160 || /[\r\n]/.test(clean)) return fallback;
  return clean;
}

type ErrorSource = "app" | "promise" | "query" | "render" | "runtime";

interface ReportedError {
  id: number;
  message: string;
  source: ErrorSource;
}

const listeners = new Set<(error: ReportedError) => void>();
let nextId = 1;

function recordId(): number {
  return nextId++;
}

/** Report an error handled in app code so the global banner can show it. */
export function reportError(caught: unknown, source: ErrorSource = "app"): void {
  const message = friendlyError(caught, "Something went wrong");
  console.error(`Manager ${source} error`, caught);
  const reported = { id: recordId(), message, source };
  for (const listener of listeners) listener(reported);
}

/** Catches render and lifecycle errors instead of leaving a blank screen. */
export class AppErrorBoundary extends Component<
  { children: ReactNode },
  { error: Error | null; resetKey: number }
> {
  state: { error: Error | null; resetKey: number } = { error: null, resetKey: 0 };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("Manager interface error", error, info);
  }

  render() {
    if (this.state.error) {
      return (
        <main className="shell flex min-h-screen flex-col items-center justify-center gap-3 p-6 text-center">
          <p className="mark">Manager</p>
          <h1 className="text-xl font-semibold">Manager hit an error</h1>
          <p role="alert" className="max-w-md text-sm text-muted-foreground">
            {friendlyError(this.state.error, "An unexpected error stopped this screen")}
          </p>
          <button
            type="button"
            className="rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground"
            onClick={() =>
              this.setState((state) => ({ error: null, resetKey: state.resetKey + 1 }))
            }
          >
            Try again
          </button>
        </main>
      );
    }
    return <Fragment key={this.state.resetKey}>{this.props.children}</Fragment>;
  }
}

/** Shows uncaught runtime and promise errors that React boundaries cannot see. */
export function GlobalErrorReporter({ children }: { children: ReactNode }) {
  const [errors, setErrors] = useState<ReportedError[]>([]);

  useEffect(() => {
    const addError = (caught: unknown, source: ErrorSource, fallback: string) => {
      const message = friendlyError(caught, fallback);
      console.error(`Manager ${source} error`, caught);
      setErrors((previous) => [...previous.slice(-2), { id: recordId(), message, source }]);
    };
    const onError = (event: ErrorEvent) => {
      addError(event.error ?? event.message, "runtime", "Unexpected browser error");
    };
    const onRejection = (event: PromiseRejectionEvent) => {
      addError(event.reason, "promise", "Unhandled promise rejection");
    };
    const onReported = (error: ReportedError) => {
      setErrors((previous) => [...previous.slice(-2), error]);
    };

    window.addEventListener("error", onError);
    window.addEventListener("unhandledrejection", onRejection);
    listeners.add(onReported);
    return () => {
      window.removeEventListener("error", onError);
      window.removeEventListener("unhandledrejection", onRejection);
      listeners.delete(onReported);
    };
  }, []);

  return (
    <>
      {children}
      {errors.length ? (
        <div
          role="alert"
          aria-live="assertive"
          className="fixed inset-x-3 bottom-3 z-50 flex flex-col gap-2 rounded-xl border border-destructive/40 bg-background p-3 text-sm shadow-lg"
        >
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0">
              <p className="font-semibold text-destructive">Something went wrong</p>
              {errors.map((error) => (
                <p key={error.id} className="break-words text-muted-foreground">
                  {error.message}
                </p>
              ))}
            </div>
            <button
              type="button"
              className="shrink-0 rounded-md border px-2 py-1 text-xs font-medium"
              onClick={() => setErrors([])}
            >
              Dismiss
            </button>
          </div>
        </div>
      ) : null}
    </>
  );
}
