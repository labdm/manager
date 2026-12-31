import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { stampRuntimeFiles, versionFromTag } from "../buildVersion";
import { isNewerBuild } from "../src/versionCheck";

describe("build version", () => {
  it("uses the release tag instead of the stale package version", () => {
    expect(versionFromTag("v0.1.10", "0.1.0")).toBe("0.1.10");
    expect(versionFromTag("  ", "0.1.0")).toBe("0.1.0");
  });

  it("treats either a version or a sha difference as a new build", () => {
    const current = { version: "0.1.0", sha: "aaaaaaa" };
    expect(isNewerBuild(current, { version: "0.1.10", sha: "aaaaaaa" })).toBe(true);
    expect(isNewerBuild(current, { version: "0.1.0", sha: "bbbbbbb" })).toBe(true);
    expect(isNewerBuild(current, { version: "0.1.0", sha: "aaaaaaa" })).toBe(false);
    expect(isNewerBuild(current, null)).toBe(false);
  });

  it("stamps sw.js and writes version.json for the update check", () => {
    const dir = mkdtempSync(join(tmpdir(), "manager-version-"));
    try {
      mkdirSync(join(dir, "assets"));
      writeFileSync(join(dir, "assets", "index-abc.js"), "export {}");
      writeFileSync(join(dir, "assets", "icons-xyz.js"), "export {}");
      writeFileSync(
        join(dir, "index.html"),
        '<script type="module" src="/assets/index-abc.js"></script>',
      );
      writeFileSync(
        join(dir, "sw.js"),
        'const BUILD = "__MANAGER_VERSION__";\nconst SHA = "__MANAGER_SHA__";\nconst ASSETS = "__MANAGER_ASSET_LIST__";\n',
      );
      stampRuntimeFiles(dir, {
        version: "0.1.10",
        sha: "abcdef0",
        builtAt: "2026-11-28T00:00:00.000Z",
      });

      const sw = readFileSync(join(dir, "sw.js"), "utf8");
      expect(sw).toContain('const BUILD = "0.1.10";');
      expect(sw).toContain('const SHA = "abcdef0";');
      expect(sw).toContain('const ASSETS = ["/assets/index-abc.js"];');
      // Lazy chunks are runtime-cached, not precached at install.
      expect(sw).not.toContain("icons-xyz");
      expect(sw).not.toContain("__MANAGER_VERSION__");
      expect(sw).not.toContain("__MANAGER_ASSET_LIST__");

      const version = JSON.parse(readFileSync(join(dir, "version.json"), "utf8"));
      expect(version.version).toBe("0.1.10");
      expect(version.sha).toBe("abcdef0");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
