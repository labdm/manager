import { execSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

export type BuildStamp = {
  version: string;
  sha: string;
  builtAt: string;
};

const ROOT = fileURLToPath(new URL(".", import.meta.url));

export function versionFromTag(tag: string | undefined, fallback: string): string {
  const value = tag?.trim();
  return value ? value.replace(/^v/, "") : fallback;
}

export function readBuildStamp(): BuildStamp {
  const pkg = JSON.parse(readFileSync(resolve(ROOT, "package.json"), "utf8")) as {
    version?: string;
  };

  let tag = process.env.MANAGER_VERSION;
  if (!tag?.trim()) {
    try {
      tag = execSync("git describe --tags --abbrev=0", {
        cwd: ROOT,
        encoding: "utf8",
        stdio: ["ignore", "pipe", "ignore"],
      }).trim();
    } catch {
      tag = undefined;
    }
  }

  let sha = process.env.VERCEL_GIT_COMMIT_SHA?.trim() ?? "";
  if (!sha) {
    try {
      sha = execSync("git rev-parse --short HEAD", {
        cwd: ROOT,
        encoding: "utf8",
        stdio: ["ignore", "pipe", "ignore"],
      }).trim();
    } catch {
      sha = "dev";
    }
  }

  return {
    version: versionFromTag(tag, pkg.version ?? "0.1.0"),
    sha: sha ? sha.slice(0, 7) : "dev",
    builtAt: process.env.VERCEL_GIT_COMMIT_DATE?.trim() || new Date().toISOString(),
  };
}

/** Hashed assets must be cached at install so an offline reload paints the app. */
function builtAssets(distDir: string): string[] {
  try {
    // Only what index.html loads for first paint. Lazy chunks (the icon
    // registry, per-icon chunks, the download page) are runtime-cached by
    // the service worker when actually fetched, not precached at install.
    const html = readFileSync(resolve(distDir, "index.html"), "utf8");
    return [...new Set(html.match(/\/assets\/[A-Za-z0-9._-]+/g) ?? [])].sort();
  } catch {
    return [];
  }
}

/** The service worker must change on every deploy so registration.update() sees it. */
export function stampRuntimeFiles(distDir: string, stamp: BuildStamp): void {
  const swPath = resolve(distDir, "sw.js");
  const source = readFileSync(swPath, "utf8");
  const stamped = source
    .replaceAll("__MANAGER_VERSION__", stamp.version)
    .replaceAll("__MANAGER_SHA__", stamp.sha)
    .replaceAll('"__MANAGER_ASSET_LIST__"', JSON.stringify(builtAssets(distDir)));
  writeFileSync(swPath, stamped);
  writeFileSync(resolve(distDir, "version.json"), `${JSON.stringify(stamp, null, 2)}\n`);
}
