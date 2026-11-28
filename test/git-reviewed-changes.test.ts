import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { GitReviewedChanges } from "../src/git-reviewed-changes.js";

let dir = "";
const git = (...args: string[]): string =>
  execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@t", ...args], { cwd: dir, encoding: "utf8" }).trim();
const commit = (message: string): string => {
  git("add", "-A");
  git("commit", "-q", "-m", message);
  return git("rev-parse", "HEAD");
};

let first = "";
let second = "";
let side = "";

beforeAll(() => {
  dir = mkdtempSync(join(tmpdir(), "git-reviewed-changes-"));
  git("init", "-q", "-b", "main");
  writeFileSync(join(dir, "a.ts"), "1\n2\n3\n4\n5\n");
  writeFileSync(join(dir, "old-name.ts"), "alpha\nbeta\ngamma\ndelta\nepsilon\n");
  writeFileSync(join(dir, "gone.ts"), "x\n");
  first = commit("first");
  writeFileSync(join(dir, "a.ts"), "1\n2\nthree\n4\n5\n");
  writeFileSync(join(dir, "new.ts"), "n\n");
  renameSync(join(dir, "old-name.ts"), join(dir, "new-name.ts"));
  rmSync(join(dir, "gone.ts"));
  second = commit("second");
  git("checkout", "-q", "-b", "side", first);
  mkdirSync(join(dir, "s"));
  writeFileSync(join(dir, "s", "s.ts"), "s\n");
  side = commit("side");
  git("checkout", "-q", "main");
});

afterAll(() => rmSync(dir, { recursive: true, force: true }));

describe("GitReviewedChanges", () => {
  it("indexes changed and unchanged lines across linear history", () => {
    const text = new GitReviewedChanges({ cwd: dir }).diff(first, second);
    expect(text).not.toBeNull();
    expect(text?.endsWith("\n")).toBe(true);
    const changes = GitReviewedChanges.index(text);
    expect(changes?.touches("a.ts", 3)).toBe(true);
    expect(changes?.touches("a.ts", 2, 1)).toBe(false);
    expect(changes?.touches("a.ts", 5)).toBe(false);
  });

  it("treats an added file as wholly changed", () => {
    expect(GitReviewedChanges.index(new GitReviewedChanges({ cwd: dir }).diff(first, second))?.touches("new.ts", 1)).toBe(true);
  });

  it("treats a pure rename as unchanged and a deleted file as absent", () => {
    const changes = GitReviewedChanges.index(new GitReviewedChanges({ cwd: dir }).diff(first, second));
    expect(changes?.touches("new-name.ts", 2)).toBe(false);
    expect(changes?.touches("gone.ts", 1)).toBe(false);
  });

  it("returns null for an unknown sha", () => {
    expect(new GitReviewedChanges({ cwd: dir }).diff("0".repeat(40), second)).toBeNull();
  });

  it("returns null for a local commit that is not an ancestor", () => {
    expect(new GitReviewedChanges({ cwd: dir }).diff(side, second)).toBeNull();
  });

  it("returns an empty string when the head is unchanged", () => {
    expect(new GitReviewedChanges({ cwd: dir }).diff(second, second)).toBe("");
  });

  it("indexes a null diff as undefined", () => {
    expect(GitReviewedChanges.index(null)).toBeUndefined();
  });

  it("rejects an empty working directory", () => {
    expect(() => new GitReviewedChanges({ cwd: "" })).toThrow();
  });
});
