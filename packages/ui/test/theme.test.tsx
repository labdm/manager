import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ThemeSettings } from "../src/ThemeSettings";
import {
  applyTheme,
  readThemePreference,
  THEME_STORAGE_KEY,
  writeThemePreference,
} from "../src/theme";

beforeEach(() => {
  window.localStorage.clear();
  document.documentElement.classList.remove("dark");
  document.documentElement.style.colorScheme = "";
});

afterEach(cleanup);

describe("theme", () => {
  it("starts on system and applies an explicit choice to the document", () => {
    expect(readThemePreference()).toBe("system");

    writeThemePreference("dark");
    expect(readThemePreference()).toBe("dark");
    expect(applyTheme("dark")).toBe("dark");
    expect(document.documentElement.classList.contains("dark")).toBe(true);
    expect(document.documentElement.style.colorScheme).toBe("dark");

    writeThemePreference("light");
    expect(applyTheme(readThemePreference())).toBe("light");
    expect(document.documentElement.classList.contains("dark")).toBe(false);
  });

  it("offers system, light, and dark in Settings", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <ThemeSettings preference="system" resolved="light" onChange={onChange} />,
    );

    const group = screen.getByRole("group", { name: "Theme" });
    expect(within(group).getByRole("button", { name: /System/ }).getAttribute("aria-pressed")).toBe("true");
    await user.click(within(group).getByRole("button", { name: /Dark/ }));
    expect(onChange).toHaveBeenCalledWith("dark");
  });

  it("ignores an unsupported stored value", () => {
    window.localStorage.setItem(THEME_STORAGE_KEY, "neon");
    expect(readThemePreference()).toBe("system");
  });
});
