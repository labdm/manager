import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AppearanceForm, MessageForm, TaskForm } from "../src/Forms";

afterEach(cleanup);

const noop = () => {};

describe("appearance picker", () => {
  it("previews the chosen icon in its color before saving and has no default label", async () => {
    const user = userEvent.setup();
    render(
      <AppearanceForm
        title="New category"
        label="Name"
        buttonLabel="Create category"
        onSubmit={noop}
        onCancel={noop}
      />,
    );

    const preview = screen.getByRole("group", { name: "Appearance preview" });
    const swatch = within(preview).getByRole("img", { name: "Icon preview" });
    expect(swatch.className).toContain("bg-gray-100");
    expect(screen.queryByText("Default color")).toBeNull();

    await user.click(screen.getByRole("button", { name: "heart icon" }));
    await user.click(screen.getByRole("button", { name: "Red" }));

    expect(swatch.className).toContain("bg-red-100");
    expect(within(preview).getByText("heart")).toBeTruthy();
    expect(within(preview).getByText("red preview")).toBeTruthy();
  });

  it("searches every installed Lucide name, including non-round-tripping exports", async () => {
    const user = userEvent.setup();
    render(
      <AppearanceForm
        title="New category"
        label="Name"
        buttonLabel="Create category"
        onSubmit={noop}
        onCancel={noop}
      />,
    );

    await user.type(screen.getByLabelText("Search icons"), "a-arrow-down");
    // The icon registry loads as a lazy chunk; give it time to arrive.
    expect(
      await screen.findByRole("button", { name: "a-arrow-down icon" }, { timeout: 5000 }),
    ).toBeTruthy();
  }, 15_000);
});

describe("entity forms", () => {
  const categories = [{ id: "cat-1", name: "Home", icon: "house", color: "green" }];

  it("lets a task carry a category into its payload", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    render(<TaskForm categories={categories} onSubmit={onSubmit} onCancel={noop} />);

    await user.type(screen.getByLabelText("Title"), "Water plants");
    await user.type(screen.getByLabelText("Notes"), "Use the blue can");
    await user.selectOptions(screen.getByLabelText("Category"), "cat-1");
    await user.click(screen.getByRole("button", { name: "Create task" }));

    expect(onSubmit).toHaveBeenCalledWith(
      expect.objectContaining({ categoryId: "cat-1", notes: "Use the blue can" }),
    );
  });

  it("keeps kind and notes while choosing a group and category", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    render(
      <TaskForm
        categories={[
          { id: "cat-1", name: "Home", groupId: "g1" },
          { id: "cat-2", name: "Kitchen", groupId: "g2" },
        ]}
        groups={[
          { id: "g1", name: "Personal", isDefault: true },
          { id: "g2", name: "Household" },
        ]}
        defaultGroupId="g1"
        onSubmit={onSubmit}
        onCancel={noop}
      />,
    );

    expect(screen.getByLabelText("Kind")).toBeTruthy();
    await user.type(screen.getByLabelText("Title"), "Wash up");
    await user.type(screen.getByLabelText("Notes"), "After dinner");
    await user.selectOptions(screen.getByLabelText("Group"), "g2");
    await user.selectOptions(screen.getByLabelText("Category"), "cat-2");
    await user.click(screen.getByRole("button", { name: "Create task" }));

    expect(onSubmit).toHaveBeenCalledWith(
      expect.objectContaining({
        itemKind: "task",
        groupId: "g2",
        categoryId: "cat-2",
        notes: "After dinner",
      }),
    );
  });

  it("shows the saved group and category on edit", () => {
    render(
      <TaskForm
        editing
        categories={[{ id: "cat-2", name: "Kitchen", groupId: "g2" }]}
        groups={[
          { id: "g1", name: "Personal", isDefault: true },
          { id: "g2", name: "Household" },
        ]}
        onSubmit={noop}
        onCancel={noop}
        initialDraft={{
          title: "Wash up",
          itemKind: "task",
          groupId: "g2",
          categoryId: "cat-2",
          notes: "After dinner",
          plannedDay: "",
          startsAt: "",
          endsAt: "",
          routine: "none",
          every: 2,
          everyUnit: "weeks",
          waiting: false,
          waitingReason: "",
          remindAt: "",
          remindTime: "",
        }}
      />,
    );

    const form = screen.getByLabelText("Edit task");
    expect((within(form).getByLabelText("Kind") as HTMLSelectElement).value).toBe("task");
    expect((within(form).getByLabelText("Group") as HTMLSelectElement).value).toBe("g2");
    expect((within(form).getByLabelText("Category") as HTMLSelectElement).value).toBe("cat-2");
    expect((within(form).getByLabelText("Notes") as HTMLInputElement).value).toBe("After dinner");
  });

  it("clears a category that does not belong once the default group arrives", async () => {
    const categories = [
      { id: "cat-home", name: "Home", groupId: "g1" },
      { id: "cat-kitchen", name: "Kitchen", groupId: "g2" },
    ];
    const { rerender } = render(
      <TaskForm
        categories={categories}
        groups={[]}
        initialDraft={{
          title: "Wash up",
          itemKind: "task",
          categoryId: "cat-kitchen",
          plannedDay: "",
          startsAt: "",
          endsAt: "",
          routine: "none",
          every: 2,
          everyUnit: "weeks",
          waiting: false,
          waitingReason: "",
          remindAt: "",
          remindTime: "",
        }}
        onSubmit={noop}
        onCancel={noop}
      />,
    );

    expect(screen.queryByRole("option", { name: "Kitchen" })).toBeNull();

    rerender(
      <TaskForm
        categories={categories}
        groups={[
          { id: "g1", name: "Personal", isDefault: true },
          { id: "g2", name: "Household" },
        ]}
        defaultGroupId="g1"
        onSubmit={noop}
        onCancel={noop}
      />,
    );

    await waitFor(() => {
      expect((screen.getByLabelText("Group") as HTMLSelectElement).value).toBe("g1");
      expect((screen.getByLabelText("Category") as HTMLSelectElement).value).toBe("");
    });
    expect(screen.getByRole("option", { name: "Home" })).toBeTruthy();
    expect(screen.queryByRole("option", { name: "Kitchen" })).toBeNull();
  });

  it("keeps a saved category until the list loads, then clears one from another group", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    const draft = {
      title: "Wash up",
      itemKind: "task" as const,
      groupId: "g2",
      categoryId: "cat-kitchen",
      plannedDay: "",
      startsAt: "",
      endsAt: "",
      routine: "none" as const,
      every: 2,
      everyUnit: "weeks" as const,
      waiting: false,
      waitingReason: "",
      remindAt: "",
      remindTime: "",
    };
    const groups = [
      { id: "g1", name: "Personal", isDefault: true },
      { id: "g2", name: "Household" },
    ];
    const { rerender } = render(
      <TaskForm
        editing
        categories={[]}
        categoriesReady={false}
        groups={groups}
        initialDraft={draft}
        onSubmit={onSubmit}
        onCancel={noop}
      />,
    );

    await user.click(screen.getByRole("button", { name: "Save task" }));
    expect(onSubmit).toHaveBeenCalledWith(
      expect.objectContaining({ groupId: "g2", categoryId: "cat-kitchen" }),
    );

    rerender(
      <TaskForm
        editing
        categories={[{ id: "cat-kitchen", name: "Kitchen", groupId: "g2" }]}
        categoriesReady
        groups={groups}
        initialDraft={draft}
        onSubmit={onSubmit}
        onCancel={noop}
      />,
    );
    expect((screen.getByLabelText("Category") as HTMLSelectElement).value).toBe("cat-kitchen");

    rerender(
      <TaskForm
        editing
        categories={[{ id: "cat-kitchen", name: "Kitchen", groupId: "g1" }]}
        categoriesReady
        groups={groups}
        initialDraft={draft}
        onSubmit={onSubmit}
        onCancel={noop}
      />,
    );
    await waitFor(() => {
      expect((screen.getByLabelText("Category") as HTMLSelectElement).value).toBe("");
    });
  });

  it("files a lesson on the calendar", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    render(<TaskForm onSubmit={onSubmit} onCancel={noop} />);

    await user.type(screen.getByLabelText("Title"), "Piano lesson");
    expect((screen.getByLabelText("Kind") as HTMLSelectElement).value).toBe("lesson");
    expect(screen.getByLabelText("Starts")).toBeTruthy();
    expect(screen.queryByLabelText("Planned day")).toBeNull();
    await user.click(screen.getByRole("button", { name: "Add to calendar" }));
    expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ title: "Piano lesson" }));
  });

  it("keeps a timed chore as a task", async () => {
    const user = userEvent.setup();
    render(<TaskForm onSubmit={noop} onCancel={noop} />);

    await user.type(screen.getByLabelText("Title"), "Do the dishes at 19:00");
    expect((screen.getByLabelText("Kind") as HTMLSelectElement).value).toBe("task");
    expect(screen.getByRole("button", { name: "Create task" })).toBeTruthy();
    expect(screen.getByLabelText("Planned day")).toBeTruthy();
  });

  it("keeps booking an appointment as a task", async () => {
    const user = userEvent.setup();
    render(<TaskForm onSubmit={noop} onCancel={noop} />);

    await user.type(screen.getByLabelText("Title"), "Book a dentist appointment");
    expect((screen.getByLabelText("Kind") as HTMLSelectElement).value).toBe("task");
    expect(screen.getByRole("button", { name: "Create task" })).toBeTruthy();
  });

  it("lets a dentist be marked as an appointment", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    render(<TaskForm onSubmit={onSubmit} onCancel={noop} />);

    await user.type(screen.getByLabelText("Title"), "Dentist");
    await user.selectOptions(screen.getByLabelText("Kind"), "appointment");
    expect(screen.getByLabelText("Ends")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Add to calendar" }));
    expect(onSubmit).toHaveBeenCalledWith(
      expect.objectContaining({ title: "Dentist", itemKind: "appointment" }),
    );
  });

  it("lets a message carry a category into its payload", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    render(<MessageForm categories={categories} onSubmit={onSubmit} onCancel={noop} />);

    await user.type(screen.getByLabelText("Title"), "Landlord wrote");
    await user.selectOptions(screen.getByLabelText("Category"), "cat-1");
    await user.click(screen.getByRole("button", { name: "Send message" }));

    expect(onSubmit).toHaveBeenCalledWith("Landlord wrote", "", "cat-1");
  });

  it("keeps delete as a text link above the save button", () => {
    render(
      <TaskForm
        editing
        onSubmit={noop}
        onCancel={noop}
        onDelete={noop}
        initialDraft={{
          title: "Water plants",
          itemKind: "task",
          plannedDay: "",
          startsAt: "",
          endsAt: "",
          routine: "none",
          every: 2,
          everyUnit: "weeks",
          waiting: false,
          waitingReason: "",
          remindAt: "",
          remindTime: "",
        }}
      />,
    );

    const form = screen.getByLabelText("Edit task");
    const del = within(form).getByRole("button", { name: "Delete task" });
    const save = within(form).getByRole("button", { name: "Save task" });
    expect(del.getAttribute("type")).toBe("button");
    expect(del.className).toContain("text-muted-foreground");
    expect(del.className).toContain("hover:underline");
    expect(del.className).not.toContain("bg-destructive");
    expect(del.className).not.toContain("bg-primary");
    expect(save.getAttribute("type")).toBe("submit");
    expect(save.compareDocumentPosition(del) & Node.DOCUMENT_POSITION_FOLLOWING).toBe(0);
  });
});
