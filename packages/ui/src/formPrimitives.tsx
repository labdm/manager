import { type ReactNode } from "react";
import { ArrowLeft } from "lucide-react";
import { Button } from "./components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "./components/ui/dialog";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "./components/ui/sheet";

export function FormFrame({
  title,
  onCancel,
  error,
  children,
}: {
  title: string;
  onCancel: () => void;
  error?: string | null;
  children: ReactNode;
}) {
  return (
    <section
      className="nav-clearance flex h-full min-h-0 flex-col p-4"
      aria-label={title}
    >
      <header className="flex shrink-0 items-center gap-2">
        <Button type="button" variant="ghost" size="icon" aria-label="Back" onClick={onCancel}>
          <ArrowLeft aria-hidden="true" />
        </Button>
        <h2 className="text-lg font-semibold">{title}</h2>
      </header>
      {error ? (
        <p role="alert" className="mt-3 shrink-0 rounded-md bg-destructive/10 p-2 text-sm text-destructive">
          {error}
        </p>
      ) : null}
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto pt-4">
        {children}
      </div>
    </section>
  );
}

/**
 * Delete is never the primary button. Edit screens use this text link, then
 * ask before anything is removed. The back arrow remains the way out.
 */
export function DeleteLink({
  label,
  onClick,
  disabled,
  type = "button",
}: {
  label: string;
  onClick?: () => void;
  disabled?: boolean;
  type?: "button" | "submit";
}) {
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      className="w-fit rounded text-sm text-muted-foreground underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50"
    >
      {label}
    </button>
  );
}

/** Asks before a delete link removes a record. Cancel stays the button. */
export function DeleteConfirm({
  title,
  description,
  confirmLabel,
  onCancel,
  onConfirm,
}: {
  title: string;
  description: string;
  confirmLabel: string;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const isPhone =
    typeof window !== "undefined" && window.matchMedia?.("(max-width: 767px)").matches;
  const body = (
    <>
      {isPhone ? (
        <SheetHeader>
          <SheetTitle>{title}</SheetTitle>
          <SheetDescription>{description}</SheetDescription>
        </SheetHeader>
      ) : (
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
      )}
      <div className="flex items-center justify-end gap-4">
        <DeleteLink label={confirmLabel} onClick={onConfirm} />
        <Button type="button" variant="outline" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </>
  );

  if (isPhone) {
    return (
      <Sheet open onOpenChange={(open) => (!open ? onCancel() : undefined)}>
        <SheetContent side="bottom" aria-label={title}>
          {body}
        </SheetContent>
      </Sheet>
    );
  }
  return (
    <Dialog open onOpenChange={(open) => (!open ? onCancel() : undefined)}>
      <DialogContent aria-label={title}>{body}</DialogContent>
    </Dialog>
  );
}

/** The primary action stays on the right. Delete is not part of this row. */
export function FormActions({
  primaryLabel,
  disabled,
}: {
  primaryLabel: string;
  disabled?: boolean;
}) {
  return (
    <div className="sticky bottom-0 mt-auto flex items-center justify-end gap-3 border-t bg-background py-3">
      <Button type="submit" disabled={disabled} className="shrink-0">
        {primaryLabel}
      </Button>
    </div>
  );
}

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="flex shrink-0 flex-col gap-1 text-sm font-medium">
      {label}
      {children}
    </label>
  );
}

