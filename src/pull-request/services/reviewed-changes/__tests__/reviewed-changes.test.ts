import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { UnifiedDiffChanges } from "@good-ground-collective/flight-rules/review";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { GitReviewedChanges } from "#src/pull-request/services/reviewed-changes/reviewed-changes.js";

let dir = "";
const git = (...args: string[]): string =>
  execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@t", ...args], { cwd: dir, encoding: "utf8" }).trim();
const commit = (message: string): string => {
  git("add", "-A");
  git("commit", "-q", "-m", message);
  return git("rev-parse", "HEAD");
};
const reviewedChanges = (): GitReviewedChanges => new GitReviewedChanges({ cwd: dir });
const changesBetween = (last: string, head: string): UnifiedDiffChanges => UnifiedDiffChanges.parse(reviewedChanges().diff(last, head) ?? "");

let first = "";
let second = "";
let third = "";
let fourth = "";
let side = "";

beforeAll(() => {
  dir = mkdtempSync(join(tmpdir(), "reviewed-changes-"));
  git("init", "-q", "-b", "main");
  writeFileSync(join(dir, "a.ts"), "1\n2\n3\n4\n5\n");
  writeFileSync(join(dir, "old-name.ts"), "alpha\nbeta\ngamma\ndelta\nepsilon\n");
  writeFileSync(join(dir, "pure-old.ts"), "p\nq\nr\n");
  writeFileSync(join(dir, "gone.ts"), "x\n");
  first = commit("first");
  writeFileSync(join(dir, "a.ts"), "1\n2\nthree\n4\n5\n");
  writeFileSync(join(dir, "new.ts"), "n\n");
  renameSync(join(dir, "pure-old.ts"), join(dir, "pure-new.ts"));
  rmSync(join(dir, "gone.ts"));
  second = commit("second");
  renameSync(join(dir, "old-name.ts"), join(dir, "new-name.ts"));
  writeFileSync(join(dir, "new-name.ts"), "alpha\nbeta\nGAMMA\ndelta\nepsilon\n");
  third = commit("third");
  writeFileSync(join(dir, "a.ts"), "1\n2\nthree\n5\n");
  fourth = commit("fourth");
  git("checkout", "-q", "-b", "side", first);
  mkdirSync(join(dir, "s"));
  writeFileSync(join(dir, "s", "s.ts"), "s\n");
  side = commit("side");
  git("checkout", "-q", "main");
});

afterAll(() => rmSync(dir, { recursive: true, force: true }));

describe("GitReviewedChanges", () => {
  it("indexes changed and unchanged lines across linear history", () => {
    const text = reviewedChanges().diff(first, second);
    expect(text?.endsWith("\n")).toBe(true);
    const changes = changesBetween(first, second);
    expect(changes.touches("a.ts", 3)).toBe(true);
    expect(changes.touches("a.ts", 2, 1)).toBe(false);
    expect(changes.touches("a.ts", 5)).toBe(false);
  });

  it("treats an added file as wholly changed", () => {
    expect(changesBetween(first, second).touches("new.ts", 1)).toBe(true);
  });

  it("treats a pure rename as unchanged and a deleted file as absent", () => {
    const changes = changesBetween(first, second);
    expect(changes.touches("pure-new.ts", 2)).toBe(false);
    expect(changes.touches("gone.ts", 1)).toBe(false);
  });

  it("keys a renamed-and-edited file on its new path and marks only the edited line", () => {
    const changes = changesBetween(second, third);
    expect(changes.touches("new-name.ts", 3)).toBe(true);
    expect(changes.touches("new-name.ts", 1)).toBe(false);
    expect(changes.touches("new-name.ts", 5)).toBe(false);
    expect(changes.touches("old-name.ts", 3)).toBe(false);
  });

  it("marks the lines bordering a removal-only hunk as touched", () => {
    const changes = changesBetween(third, fourth);
    expect(changes.touches("a.ts", 3, 2)).toBe(true);
    expect(changes.touches("a.ts", 1)).toBe(false);
  });

  it("returns null for an unknown sha", () => {
    expect(reviewedChanges().diff("0".repeat(40), second)).toBeNull();
  });

  it("returns null for a sha that is not 40 or 64 hex characters", () => {
    expect(reviewedChanges().diff("a".repeat(50), second)).toBeNull();
  });

  it("returns null for a local commit that is not an ancestor", () => {
    expect(reviewedChanges().diff(side, second)).toBeNull();
  });

  it("returns an empty string when the head is unchanged", () => {
    expect(reviewedChanges().diff(second, second)).toBe("");
  });

  it("returns null when the directory is not a git repository", () => {
    const outside = mkdtempSync(join(tmpdir(), "not-a-repo-"));
    try {
      expect(new GitReviewedChanges({ cwd: outside }).diff(first, second)).toBeNull();
    } finally {
      rmSync(outside, { recursive: true, force: true });
    }
  });

  it("returns null instead of throwing when git cannot produce the diff", () => {
    writeFileSync(join(dir, "broken.ts"), "before\n");
    const base = commit("broken base");
    writeFileSync(join(dir, "broken.ts"), "after\n");
    const changed = commit("broken change");
    const blob = git("rev-parse", `${changed}:broken.ts`);
    rmSync(join(dir, ".git", "objects", blob.slice(0, 2), blob.slice(2)));

    expect(reviewedChanges().diff(base, changed)).toBeNull();
  });
});
