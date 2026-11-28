import type { BuildInfo } from "@manager/ui";

type BuildIdentity = Pick<BuildInfo, "version" | "sha">;

/**
 * Any difference means the loaded page is not the build on the server.
 * The sha matters too: two deploys of the same release can still ship new assets.
 */
export function isNewerBuild(
  current: BuildIdentity,
  remote: Partial<BuildIdentity> | null,
): boolean {
  if (!remote) return false;
  if (remote.version && remote.version !== current.version) return true;
  if (remote.sha && remote.sha !== current.sha) return true;
  return false;
}
