import { execFileSync } from "node:child_process";
import { mkdtempSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import { LocalWorkspaceGit } from "#src/action-steps/services/context-gathering/workspace-git.js";
import { MalformedDiffStatError, UnknownChangeStatusError } from "#src/pull-request/services/git-changes/git-change-set-errors.js";
import { LocalGitChangeSet } from "#src/pull-request/services/git-changes/git-change-set.js";

describe("LocalGitChangeSet", () => {
  let workspace: string;

  const git = (...args: string[]): string =>
    execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@t", ...args], { cwd: workspace, encoding: "utf8" }).trim();

  const write = (name: string, contents: string | Buffer): void => writeFileSync(join(workspace, name), contents);

  const commitAll = (message: string): string => {
    git("add", "-A");
    git("commit", "-q", "-m", message);
    return git("rev-parse", "HEAD");
  };

  const changes = (base: string, head: string) => new LocalGitChangeSet({ git: new LocalWorkspaceGit({ cwd: workspace }) }).collect({ mergeBase: base, headSha: head });

  beforeEach(() => {
    workspace = mkdtempSync(join(tmpdir(), "change-set-"));
    git("init", "-q");
  });

  it("lists added, modified, removed and renamed files with their line counts", () => {
    write("kept.ts", "1\n2\n3\n");
    write("gone.ts", "x\ny\n");
    write("moved.ts", "a\nb\nc\nd\ne\nf\ng\nh\n");
    const base = commitAll("base");
    write("kept.ts", "1\n2\nthree\nfour\n");
    rmSync(join(workspace, "gone.ts"));
    renameSync(join(workspace, "moved.ts"), join(workspace, "renamed.ts"));
    write("fresh.ts", "new\n");
    const head = commitAll("head");

    const { files, changedLines } = changes(base, head);

    expect(files).toEqual([
      { filename: "fresh.ts", status: "added", additions: 1, deletions: 0 },
      { filename: "gone.ts", status: "removed", additions: 0, deletions: 2 },
      { filename: "kept.ts", status: "modified", additions: 2, deletions: 1 },
      { filename: "renamed.ts", status: "renamed", additions: 0, deletions: 0, previous_filename: "moved.ts" },
    ]);
    expect(changedLines).toBe(6);
  });

  it("counts a renamed file's edits under its new name", () => {
    write("old.ts", "a\nb\nc\nd\ne\nf\ng\nh\n");
    const base = commitAll("base");
    renameSync(join(workspace, "old.ts"), join(workspace, "new.ts"));
    write("new.ts", "a\nb\nc\nd\ne\nf\ng\nH\n");
    const head = commitAll("head");

    expect(changes(base, head).files).toEqual([{ filename: "new.ts", status: "renamed", additions: 1, deletions: 1, previous_filename: "old.ts" }]);
  });

  it("counts a binary file as zero lines", () => {
    write("data.bin", Buffer.from([0, 1, 2, 3]));
    const base = commitAll("base");
    write("data.bin", Buffer.from([0, 9, 9, 9, 9]));
    write("image.bin", Buffer.from([0, 1]));
    const head = commitAll("head");

    const { files, changedLines } = changes(base, head);

    expect(files).toEqual([
      { filename: "data.bin", status: "modified", additions: 0, deletions: 0 },
      { filename: "image.bin", status: "added", additions: 0, deletions: 0 },
    ]);
    expect(changedLines).toBe(0);
  });

  it("keeps paths with spaces and non-ASCII characters unquoted", () => {
    write("base.ts", "1\n");
    const base = commitAll("base");
    write("my file é.ts", "1\n2\n");
    const head = commitAll("head");

    expect(changes(base, head).files).toEqual([{ filename: "my file é.ts", status: "added", additions: 2, deletions: 0 }]);
  });

  it("lists nothing for identical commits", () => {
    write("a.ts", "1\n");
    const base = commitAll("base");

    expect(changes(base, base)).toEqual({ files: [], changedLines: 0 });
  });

  it("names a git status it cannot map to a pull request file status", () => {
    const stubbed = new LocalGitChangeSet({
      git: { run: (args) => (args.includes("--name-status") ? "U\0conflict.ts\0" : ""), hasCommit: () => true },
    });

    expect(() => stubbed.collect({ mergeBase: "a", headSha: "b" })).toThrow(UnknownChangeStatusError);
  });

  it("names a numstat record it cannot read", () => {
    const stubbed = new LocalGitChangeSet({
      git: { run: (args) => (args.includes("--numstat") ? "garbage\0" : ""), hasCommit: () => true },
    });

    expect(() => stubbed.collect({ mergeBase: "a", headSha: "b" })).toThrow(MalformedDiffStatError);
  });
});
