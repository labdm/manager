import { ArrowLeft, ChevronRight, Pencil, Users } from "lucide-react";
import { Badge } from "./components/ui/badge";
import { Button } from "./components/ui/button";
import { ProgressionLogForm, QuestStepForm } from "./Forms";
import { useLucideIcon } from "./iconCatalog";
import { colorClass } from "./shellFacts";
import type { FeedRow, GroupItem, GroupMemberPreview, InviteItem } from "./shellTypes";

export function DetailHeader({ onBack, onEdit }: { onBack: () => void; onEdit?: () => void }) {
  return (
    <header className="flex items-center justify-between gap-2">
      <Button type="button" variant="ghost" size="icon" aria-label="Back" onClick={onBack}>
        <ArrowLeft aria-hidden="true" />
      </Button>
      {onEdit ? (
        <Button type="button" variant="ghost" size="icon" aria-label="Edit" onClick={onEdit}>
          <Pencil aria-hidden="true" />
        </Button>
      ) : null}
    </header>
  );
}

export function RowDetail({
  row,
  tasks,
  groupName,
  categoryName,
  onBack,
  onEdit,
  onAction,
  onSecondary,
  onAnswer,
  onLog,
  onAddStep,
}: {
  row: FeedRow;
  tasks: ReadonlyArray<{ id: string; title: string }>;
  groupName?: string | null;
  categoryName?: string | null;
  onBack: () => void;
  onEdit?: () => void;
  onAction: () => void;
  onSecondary?: () => void;
  onAnswer?: (optionId: string) => void;
  onLog?: (amount: number) => void;
  onAddStep?: (taskId: string) => void;
}) {
  const specialized = row.type === "question" || row.type === "progression" || row.type === "quest";
  return (
    <section className="nav-clearance flex h-full flex-col gap-4 overflow-y-auto p-4" aria-label="Row detail">
      <DetailHeader onBack={onBack} onEdit={onEdit} />
      <div className="flex items-start gap-2">
        {row.isNew ? <Badge>NEW</Badge> : null}
        <h2 className="text-xl font-semibold">{row.title}</h2>
      </div>
      {row.body ? <p className="text-sm text-muted-foreground">{row.body}</p> : null}
      {row.type === "quest" && row.steps?.length ? (
        <ul className="flex flex-col gap-1 text-sm" aria-label="Quest steps">
          {row.steps.map((step) => (
            <li key={step.id}>{step.title}</li>
          ))}
        </ul>
      ) : null}
      <dl className="flex flex-col gap-2 text-sm">
        {row.type === "task" && groupName ? (
          <div><dt className="inline font-medium">Group: </dt><dd className="inline">{groupName}</dd></div>
        ) : null}
        {row.type === "task" && categoryName ? (
          <div><dt className="inline font-medium">Category: </dt><dd className="inline">{categoryName}</dd></div>
        ) : null}
        {row.progress ? (
          <div><dt className="inline font-medium">Progress: </dt><dd className="inline">{row.progress}</dd></div>
        ) : null}
        {row.dueText ? (
          <div><dt className="inline font-medium">Due: </dt><dd className="inline">{row.dueText}</dd></div>
        ) : null}
        {row.resourceDelta ? (
          <div><dt className="inline font-medium">Resource: </dt><dd className="inline">{row.resourceDelta}</dd></div>
        ) : null}
        {row.groupMark ? (
          <div className="text-muted-foreground">
            <Users className="size-4" aria-hidden="true" />
            <span className="sr-only">Shared group</span>
          </div>
        ) : null}
      </dl>
      <div className="flex flex-col gap-3">
        {row.type === "question" && row.options?.length ? (
          <div className="flex flex-wrap gap-2" aria-label="Answer options">
            {row.options.map((option) => (
              <Button key={option.id} type="button" onClick={() => onAnswer?.(option.id)}>
                {option.label}
              </Button>
            ))}
          </div>
        ) : null}
        {row.type === "progression" && onLog ? <ProgressionLogForm onLog={onLog} /> : null}
        {row.type === "quest" && onAddStep ? <QuestStepForm tasks={tasks} onAdd={onAddStep} /> : null}
        {!specialized && row.action ? (
          <Button type="button" onClick={onAction}>{row.action}</Button>
        ) : null}
        {onSecondary ? (
          <Button type="button" variant="outline" onClick={onSecondary}>
            Decline
          </Button>
        ) : null}
      </div>
    </section>
  );
}

function memberInitials(member: GroupMemberPreview): string {
  const parts = (member.name ?? member.email ?? "?")
    .trim()
    .split(/[\s@._-]+/)
    .filter(Boolean);
  if (!parts.length) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

function AvatarStack({ members }: { members: ReadonlyArray<GroupMemberPreview> }) {
  return (
    <div
      role="img"
      aria-label={`${members.length} member ${members.length === 1 ? "avatar" : "avatars"}`}
      className="flex -space-x-2"
    >
      {members.slice(0, 7).map((member) => (
        <span
          key={member.id}
          title={member.name ?? member.email ?? "Member"}
          className="flex size-7 items-center justify-center rounded-full border-2 border-background bg-muted text-[10px] font-semibold text-muted-foreground"
        >
          {memberInitials(member)}
        </span>
      ))}
    </div>
  );
}

function memberLabel(count: number): string {
  return `${count} ${count === 1 ? "member" : "members"}`;
}

function inviteLabel(count: number): string {
  return `${count} invited`;
}

export function GroupRow({
  group,
  selected,
  invitedCount,
  onOpen,
}: {
  group: GroupItem;
  selected: boolean;
  invitedCount: number;
  onOpen: () => void;
}) {
  const Icon = useLucideIcon(group.icon);
  const members = group.members ?? [];
  const count = group.memberCount ?? members.length;
  return (
    <li>
      <button
        type="button"
        aria-label={`Open ${group.name}`}
        aria-current={selected ? "true" : undefined}
        onClick={onOpen}
        className={`flex w-full items-center gap-3 rounded-xl border bg-card p-3 text-left shadow-sm transition-colors hover:bg-accent/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
          selected ? "border-primary/50 bg-accent/30" : ""
        }`}
      >
        <span className={`flex size-10 shrink-0 items-center justify-center rounded-lg ${colorClass(group.color)}`}>
          <Icon className="size-5" aria-hidden="true" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-2">
            <span className="truncate font-medium">{group.name}</span>
            {group.isDefault ? <Badge variant="secondary">Default</Badge> : null}
          </span>
          <span className="block truncate text-xs text-muted-foreground">
            {group.isDefault ? "Your private space" : group.role ?? "Member"}
            {!group.isDefault && group.canInvite ? " · can invite" : ""}
          </span>
        </span>
        <span className="flex shrink-0 flex-col items-end gap-1">
          <AvatarStack members={members} />
          <span className="text-xs text-muted-foreground">
            <span>{memberLabel(count)}</span>
            {invitedCount ? <span> · {inviteLabel(invitedCount)}</span> : null}
          </span>
        </span>
        <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
      </button>
    </li>
  );
}

export function GroupDetail({
  group,
  invited,
  me,
  onBack,
  onInvite,
  onCreateGroup,
  onEdit,
}: {
  group: GroupItem;
  invited: ReadonlyArray<InviteItem>;
  me?: { id?: string | null; name?: string | null; email?: string | null } | null;
  onBack: () => void;
  onInvite: () => void;
  onCreateGroup: () => void;
  onEdit: () => void;
}) {
  const Icon = useLucideIcon(group.icon);
  const viewerEmail = me?.email?.trim().toLowerCase();
  const members = (group.members ?? []).map((member) => {
    const isSelf =
      (Boolean(me?.id) && String(member.id) === String(me?.id)) ||
      (Boolean(viewerEmail) && member.email?.toLowerCase() === viewerEmail);
    if (!isSelf) return member;
    return {
      ...member,
      isSelf: true,
      name: member.name || me?.name || undefined,
      email: member.email || me?.email || undefined,
    };
  });
  const count = group.memberCount ?? members.length;
  const canInvite = Boolean(group.canInvite && !group.isDefault);

  return (
    <section className="nav-clearance flex h-full flex-col gap-4 overflow-y-auto p-4" aria-label="Group detail">
      <DetailHeader onBack={onBack} onEdit={onEdit} />
      <div className="flex items-start gap-3">
        <span className={`flex size-12 shrink-0 items-center justify-center rounded-xl ${colorClass(group.color)}`}>
          <Icon className="size-6" aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h2 className="truncate text-xl font-semibold">{group.name}</h2>
            {group.isDefault ? <Badge variant="secondary">Default</Badge> : null}
          </div>
          <p className="text-sm text-muted-foreground">
            {group.isDefault
              ? "Your personal space. Tasks that have no group live here."
              : "A shared space for people and the items you give them."}
          </p>
        </div>
      </div>

      <div className="rounded-xl border bg-card p-3">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <span className="font-medium">{memberLabel(count)}</span>
            {invited.length ? (
              <span className="text-xs text-muted-foreground">· {inviteLabel(invited.length)}</span>
            ) : null}
          </div>
          <AvatarStack members={members} />
        </div>
        <ul className="mt-3 flex flex-col gap-2" aria-label="Group members">
          {members.length || invited.length ? (
            <>
              {members.map((member) => (
                <li key={member.id} className="flex items-center justify-between gap-3 text-sm">
                  <span className="flex min-w-0 items-center gap-2">
                    <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-muted text-[10px] font-semibold text-muted-foreground">
                      {memberInitials(member)}
                    </span>
                    <span className="min-w-0">
                      <span className="block truncate font-medium">
                        {member.name ?? member.email ?? "Member"}
                        {member.isSelf ? <span className="ml-2 text-xs font-normal text-muted-foreground">You</span> : null}
                      </span>
                      {member.name && member.email ? (
                        <span className="block truncate text-xs text-muted-foreground">{member.email}</span>
                      ) : null}
                    </span>
                  </span>
                  <span className="shrink-0 text-xs capitalize text-muted-foreground">{member.role ?? "member"}</span>
                </li>
              ))}
              {invited.map((invite) => (
                <li key={invite.id} className="flex items-center justify-between gap-3 text-sm">
                  <span className="flex min-w-0 items-center gap-2">
                    <span className="flex size-7 shrink-0 items-center justify-center rounded-full border border-dashed bg-muted text-[10px] font-semibold text-muted-foreground">
                      ···
                    </span>
                    <span className="truncate">{invite.email ?? "Invite"}</span>
                  </span>
                  <span className="shrink-0 text-xs capitalize text-muted-foreground">Invited</span>
                </li>
              ))}
            </>
          ) : (
            <li className="text-sm text-muted-foreground">No members to show yet.</li>
          )}
        </ul>
      </div>

      {canInvite ? (
        <Button type="button" className="self-start" onClick={onInvite}>
          Invite people
        </Button>
      ) : (
        <div className="flex flex-col items-start gap-2 rounded-xl border border-dashed p-3 text-sm text-muted-foreground">
          <p>
            {group.isDefault
              ? `${group.name} is private. Create a group to invite people.`
              : "You can view this group, but only an owner or admin can invite people."}
          </p>
          {group.isDefault ? (
            <Button type="button" variant="outline" onClick={onCreateGroup}>
              Create group
            </Button>
          ) : null}
        </div>
      )}

    </section>
  );
}

/**
 * The signed-in shell shared by the web app and the desktop client.
 * Writes go through makeFunctionReference refs in homeApi.
 */
