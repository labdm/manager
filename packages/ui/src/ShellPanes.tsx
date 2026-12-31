import type { ReactNode } from "react";
import { Button } from "./components/ui/button";
import {
  AppearanceForm,
  DeleteGroupForm,
  InviteForm,
  MessageForm,
  NameForm,
  emptyTaskDraft,
  ProgressionForm,
  ResourceForm,
  RoutingForm,
  TaskForm,
} from "./Forms";
import { SectionMeter } from "./SectionMeter";
import { ProductRow } from "./Row";
import { CatalogIcon } from "./iconCatalog";
import { GroupRow } from "./ShellDetails";
import { colorClass } from "./shellFacts";
import type { FormKind } from "./shellTypes";
import { swipeOffer } from "./rowSwipe";
import { resetCountdown } from "./resetCountdown";
import type { ShellActions } from "./shellActions";
import type { ShellData } from "./shellData";

export function ShellFormPane({ data, actions, kind }: { data: ShellData; actions: ShellActions; kind: FormKind }): ReactNode {
  const { categories, categoriesSubscription, groups, writableGroups, writableDefaultGroupId, editingRow, selectedGroup, error, setConfirmDelete } = data;
  const { submitTask, submitTaskEdit, taskDraftFromRow, submitMessage, submitMessageEdit, submitGroup, submitGroupEdit, submitGroupDelete, submitInvite, submitCategory, submitResource, submitQuest, submitProgression, submitRouting, resetPanes, closeFormToGroup, openForm } = actions;
  switch (kind) {
    case "task":
      return (
        <TaskForm
          categories={categories}
          categoriesReady={categoriesSubscription.data !== undefined}
          groups={writableGroups}
          defaultGroupId={writableDefaultGroupId}
          onSubmit={(draft) => void submitTask(draft)}
          onCancel={resetPanes}
          error={error}
        />
      );
    case "editTask":
      return (
        <TaskForm
          editing
          categories={categories}
          categoriesReady={categoriesSubscription.data !== undefined}
          groups={
            editingRow?.groupId && !writableGroups.some((group) => group.id === editingRow.groupId)
              ? [
                  ...writableGroups,
                  ...groups.filter((group) => group.id === editingRow.groupId),
                ]
              : writableGroups
          }
          defaultGroupId={writableDefaultGroupId}
          initialDraft={editingRow ? taskDraftFromRow(editingRow) : emptyTaskDraft()}
          onSubmit={(draft) => void submitTaskEdit(draft)}
          onCancel={resetPanes}
          onDelete={editingRow ? () => setConfirmDelete(editingRow) : undefined}
          error={error}
        />
      );
    case "message":
      return (
        <MessageForm
          categories={categories}
          onSubmit={(title, body, categoryId) => void submitMessage(title, body, categoryId)}
          onCancel={resetPanes}
          error={error}
        />
      );
    case "editMessage":
      return (
        <MessageForm
          editing
          categories={categories}
          initialTitle={editingRow?.title ?? ""}
          initialBody={editingRow?.body ?? ""}
          initialCategoryId={editingRow?.categoryId}
          onSubmit={(title, body, categoryId) => void submitMessageEdit(title, body, categoryId)}
          onCancel={resetPanes}
          error={error}
        />
      );
    case "group":
      return <AppearanceForm title="New group" label="Name" buttonLabel="Create group" onSubmit={(value, appearance) => void submitGroup(value, appearance)} onCancel={closeFormToGroup} error={error} />;
    case "editGroup":
      return <AppearanceForm
        title="Edit group"
        label="Name"
        buttonLabel="Save group"
        initialValue={selectedGroup?.name ?? ""}
        initialIcon={selectedGroup?.icon}
        initialColor={selectedGroup?.color}
        onSubmit={(value, appearance) => void submitGroupEdit(value, appearance)}
        onCancel={closeFormToGroup}
        onDelete={
          selectedGroup && !selectedGroup.isDefault ? () => openForm("deleteGroup") : undefined
        }
        error={error}
      />;
    case "deleteGroup":
      return <DeleteGroupForm groupName={selectedGroup?.name} onSubmit={(confirmation) => void submitGroupDelete(confirmation)} onCancel={closeFormToGroup} error={error} />;
    case "invite":
      return <InviteForm groupName={selectedGroup?.name} onSubmit={(email) => void submitInvite(email)} onCancel={closeFormToGroup} error={error} />;
    case "category":
      return <AppearanceForm title="New category" label="Name" buttonLabel="Create category" onSubmit={(value, appearance) => void submitCategory(value, appearance)} onCancel={resetPanes} error={error} />;
    case "resource":
      return <ResourceForm onSubmit={(title, quantity) => void submitResource(title, quantity)} onCancel={resetPanes} error={error} />;
    case "routing":
      return <RoutingForm onSubmit={(name, cadence, title) => void submitRouting(name, cadence, title)} onCancel={resetPanes} error={error} />;
    case "quest":
      return <NameForm title="New quest" label="Title" buttonLabel="Create quest" onSubmit={(value) => void submitQuest(value)} onCancel={resetPanes} error={error} />;
    case "progression":
      return <ProgressionForm onSubmit={(title, target, unit) => void submitProgression(title, target, unit)} onCancel={resetPanes} error={error} />;
  }
}

export function ShellListPane({ data, actions }: { data: ShellData; actions: ShellActions }) {
  const { destination, groups, categories, resources, rows, selected, revealed, setRevealed, justDone, swipeActions, chip, incomingInvites, selectedGroupId, pendingInvitesByGroup, clock, resetMinute, burst } = data;
  const { openGroup, openForm, openRow, rowAction, runSwipe, respondToInvite, declineInvite } = actions;
  if (destination === "groups") {
    return (
      <div className="flex flex-col gap-4 p-4">
        <div>
          <h2 className="text-lg font-semibold">Groups</h2>
          <p className="text-sm text-muted-foreground">
            Groups hold the people and items you share.
          </p>
        </div>
        {incomingInvites.length > 0 ? (
          <section aria-label="Group invitations" role="region" className="flex flex-col gap-2">
            <h3 className="text-sm font-semibold">Invitations for you</h3>
            <ul className="flex flex-col gap-2 text-sm">
              {incomingInvites.map((invite) => (
                <li
                  key={invite.id}
                  className="flex items-center justify-between gap-3 rounded-xl border bg-card px-3 py-2"
                >
                  <span className="min-w-0">
                    <span className="font-medium">{invite.groupName ?? "A group"}</span>
                    <span className="text-muted-foreground"> · Invitation pending</span>
                  </span>
                  <span className="flex shrink-0 gap-2">
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => void respondToInvite(invite.id, true)}
                    >
                      Accept
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => void respondToInvite(invite.id, false)}
                    >
                      Decline
                    </Button>
                  </span>
                </li>
              ))}
            </ul>
          </section>
        ) : null}
        <ul className="flex flex-col gap-2 text-sm" aria-label="Groups">
          {groups.length ? (
            groups.map((group) => (
              <GroupRow
                key={group.id}
                group={group}
                selected={selectedGroupId === group.id}
                invitedCount={(pendingInvitesByGroup.get(group.id) ?? []).length}
                onOpen={() => openGroup(group)}
              />
            ))
          ) : (
            <li className="rounded-xl border border-dashed p-4 text-sm text-muted-foreground">
              No groups yet. Create one to invite people.
            </li>
          )}
        </ul>
      </div>
    );
  }

  if (destination === "categories") {
    return (
      <div className="flex flex-col gap-3 p-4">
        <Button type="button" className="self-start" onClick={() => openForm("category")}>
          Create category
        </Button>
        <ul className="flex flex-col gap-2 text-sm">
          {categories.map((category) => (
            <li key={category.id} className="flex items-center gap-2 rounded-xl border bg-card px-3 py-2">
              <span className={`flex size-7 items-center justify-center rounded-md ${colorClass(category.color)}`}>
                <CatalogIcon name={category.icon} className="size-4" />
              </span>
              <span className="font-medium">{category.name ?? category.title}</span>
            </li>
          ))}
        </ul>
      </div>
    );
  }

  if (destination === "resources") {
    return (
      <div className="flex flex-col gap-3 p-4">
        <Button type="button" className="self-start" onClick={() => openForm("resource")}>
          Create resource
        </Button>
        <ul className="flex flex-col gap-2 text-sm">
          {resources.map((resource) => (
            <li key={resource.id} className="flex items-center justify-between rounded-md border bg-card px-3 py-2">
              <span className="font-medium">{resource.title}</span>
              <span className="text-muted-foreground">
                {resource.quantity ?? 0}
                {resource.unit ? ` ${resource.unit}` : ""}
              </span>
            </li>
          ))}
        </ul>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3 p-3">
      {destination === "tasks" ? (
        <SectionMeter
          rows={rows.map((row) => (justDone.has(row.id) ? { ...row, done: true, waiting: false } : row))}
          resetText={resetCountdown(chip, clock, resetMinute)}
        />
      ) : null}
      {rows.length ? (
        <ul className="flex flex-col gap-2">
          {rows.map((row) => {
            const shown = justDone.has(row.id) ? { ...row, done: true, waiting: false, action: null } : row;
            return (
            <ProductRow
              key={row.id}
                row={shown}
                selected={selected?.id === row.id}
                celebrating={burst?.id === row.id}
                swipe={swipeOffer(shown, swipeActions)}
                revealed={revealed?.id === row.id ? revealed.side : null}
                onReveal={(side) => setRevealed(side ? { id: row.id, side } : null)}
                onSwipeAction={(action) => void runSwipe(shown, action)}
                onOpen={() => openRow(row)}
                onAction={() => void rowAction(shown)}
                onSecondary={row.type === "invite" ? () => void declineInvite(row) : undefined}
              />
            );
          })}
        </ul>
      ) : (
        <p className="p-3 text-sm text-muted-foreground">Nothing here yet.</p>
      )}
    </div>
  );
}

