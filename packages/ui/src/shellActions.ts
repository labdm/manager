import type { ShellData } from "./shellData";
import { useShellNav } from "./shellNav";
import { useShellSubmits } from "./shellSubmits";

export function useShellActions(data: ShellData) {
  const nav = useShellNav(data);
  const submits = useShellSubmits(data, nav);
  return { ...nav, ...submits };
}

export type ShellActions = ReturnType<typeof useShellActions>;
