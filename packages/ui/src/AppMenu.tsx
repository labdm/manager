import { useState, type ReactNode } from "react";
import {
  ChevronRight,
  Heart,
  Info,
  LayoutGrid,
  ListChecks,
  Menu as MenuIcon,
  MessageCircle,
  Package,
  ScrollText,
  Settings,
  Shapes,
  Trophy,
  Users,
} from "lucide-react";
import { Badge } from "./components/ui/badge";
import { Button } from "./components/ui/button";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "./components/ui/sheet";
import { cn } from "./lib/utils";
import { ManagerMark } from "./ManagerMark";
import { DONATE_URL } from "./support";
import type { Destination, MenuPage } from "./shellTypes";

export type ShellProfile = {
  name?: string | null;
  email?: string | null;
  imageUrl?: string | null;
};

const GO: ReadonlyArray<{
  id: Destination | "achievements";
  label: string;
  icon: typeof ListChecks;
  count?: "messages" | "tasks";
}> = [
  { id: "messages", label: "Messages", icon: MessageCircle, count: "messages" },
  { id: "tasks", label: "Tasks", icon: ListChecks, count: "tasks" },
  { id: "groups", label: "Groups", icon: Users },
  { id: "categories", label: "Categories", icon: Shapes },
  { id: "resources", label: "Resources", icon: Package },
  { id: "achievements", label: "Achievements", icon: Trophy },
];

function initials(name: string | null | undefined): string {
  const parts = (name ?? "").trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "You";
  return parts.slice(0, 2).map((part) => part[0]?.toUpperCase() ?? "").join("");
}

export function MenuButton({
  onSelect,
  onDestination,
  profile,
  onManageAccount,
  accountControl,
  counts,
  className,
}: {
  onSelect: (page: MenuPage) => void;
  onDestination: (destination: Destination) => void;
  profile?: ShellProfile;
  onManageAccount?: () => void;
  accountControl?: ReactNode;
  counts?: { tasks?: number; messages?: number };
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const name = profile?.name?.trim() || "Signed in";
  const email = profile?.email?.trim();

  function close(run: () => void) {
    setOpen(false);
    run();
  }

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button
          type="button"
          variant="outline"
          size="icon"
          className={cn("size-10 shrink-0 p-0", className)}
          aria-label="Menu"
        >
          <MenuIcon className="size-5" aria-hidden="true" />
        </Button>
      </SheetTrigger>
      <SheetContent side="left" aria-label="Menu" className="flex h-full w-[min(22rem,88vw)] flex-col gap-0 p-0">
        <SheetHeader className="border-b px-3 py-3 pr-12">
          <SheetTitle className="sr-only">Menu</SheetTitle>
          <ManagerMark />
        </SheetHeader>
        <nav className="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto px-2 py-3" aria-label="Menu pages">
          <p className="px-1 pb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Go</p>
          {GO.map((item) => {
            const Icon = item.icon;
            const count = item.count ? counts?.[item.count] ?? 0 : 0;
            const label = count > 0 ? `${item.label}, ${count} new` : item.label;
            return (
              <Button
                key={item.id}
                type="button"
                variant="ghost"
                className="justify-start px-3"
                aria-label={label}
                onClick={() =>
                  close(() => {
                    if (item.id === "achievements") onSelect("achievements");
                    else onDestination(item.id);
                  })
                }
              >
                <Icon aria-hidden="true" />
                {item.label}
                {count > 0 ? <Badge variant="secondary" className="ml-auto">{count}</Badge> : null}
              </Button>
            );
          })}
          <div className="my-3 h-px bg-border" role="separator" />
          <p className="px-1 pb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Library</p>
          <Button type="button" variant="ghost" className="justify-start px-3" onClick={() => close(() => onSelect("manage"))}>
            <LayoutGrid aria-hidden="true" />
            Manage
          </Button>
        </nav>
        <div className="shrink-0 border-t px-2 py-2">
          <Button type="button" variant="ghost" className="w-full justify-start px-3" onClick={() => close(() => onSelect("settings"))}>
            <Settings aria-hidden="true" />
            Settings
          </Button>
          <Button type="button" variant="ghost" className="w-full justify-start px-3" onClick={() => close(() => onSelect("about"))}>
            <Info aria-hidden="true" />
            About
          </Button>
          <Button type="button" variant="ghost" className="w-full justify-start px-3" onClick={() => close(() => onSelect("changelog"))}>
            <ScrollText aria-hidden="true" />
            Changelog
          </Button>
          <Button type="button" variant="ghost" className="w-full justify-start px-3" asChild>
            <a href={DONATE_URL} target="_blank" rel="noreferrer">
              <Heart aria-hidden="true" />
              Support
            </a>
          </Button>
          <div className="mt-2 border-t pt-2">
            {accountControl ? (
              <div className="flex w-full items-center rounded-xl px-2 py-2 text-left">
                {accountControl}
              </div>
            ) : (
              <button
                type="button"
                className="flex w-full items-center gap-3 rounded-xl px-2 py-2 text-left transition-colors hover:bg-accent/60 active:bg-accent"
                aria-label="Manage account"
                onClick={() => close(() => (onManageAccount ?? (() => window.location.assign("/profile")))())}
              >
                {profile?.imageUrl ? (
                  <img src={profile.imageUrl} alt="" className="size-10 rounded-full object-cover" />
                ) : (
                  <span className="flex size-10 items-center justify-center rounded-full bg-primary text-xs font-semibold text-primary-foreground">
                    {initials(profile?.name)}
                  </span>
                )}
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium">{name}</span>
                  {email ? <span className="block truncate text-xs text-muted-foreground">{email}</span> : null}
                </span>
                <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
}
