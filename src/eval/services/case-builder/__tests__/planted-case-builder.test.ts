import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { ProcessEvalEnvironment } from "#src/config/services/eval-environment/eval-environment.js";
import { LocalOriginRepository, type OriginCommits, type WrittenCaseOptions } from "#src/eval/services/case-builder/__tests__/fixtures/local-origin-repository.js";
import {
  BaseShaMismatchError,
  CloneFailedError,
  FetchFailedError,
  HeadShaMismatchError,
  IssueAnchorOutsideDiffError,
  IssueLineBeyondFileError,
  IssuePathMissingAtHeadError,
  IssuePathUntouchedByPatchError,
  PatchDoesNotApplyError,
  PlantMarkerInPatchError,
  SourceCommitUnreachableError,
} from "#src/eval/services/case-builder/case-builder-errors.js";
import { CachedClonePlantedCaseBuilder } from "#src/eval/services/case-builder/planted-case-builder.js";
import { DirectoryCaseStore } from "#src/eval/services/case-store/case-store.js";

describe("CachedClonePlantedCaseBuilder", () => {
  let root: string;
  let origin: LocalOriginRepository;
  let commits: OriginCommits;

  const builder = (options: { remoteBaseUrl?: string; home?: string } = {}) => {
    const { PATH, HOME } = new ProcessEvalEnvironment().evalInput();
    return new CachedClonePlantedCaseBuilder({
      store: new DirectoryCaseStore({ directory: origin.casesDir }),
      cacheDir: origin.cacheDir,
      remoteBaseUrl: options.remoteBaseUrl ?? origin.remoteBaseUrl,
      gitPassthrough: { PATH, HOME: options.home ?? HOME },
    });
  };

  const deletionPatch = [
    "diff --git a/quota.txt b/quota.txt",
    "--- a/quota.txt",
    "+++ b/quota.txt",
    "@@ -9,3 +9,2 @@",
    " entry 9",
    "-entry 10",
    " entry 11",
    "",
  ].join("\n");

  const recorded = (options: WrittenCaseOptions) => {
    origin.writeCase(options, commits);
    return builder().build(options.caseId, { record: true });
  };

  const patchedWith = (replacement: string): string => commits.plantPatch.replace("+entry fifteen", `+${replacement}`);

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), "case-builder-"));
    origin = new LocalOriginRepository({ root });
    commits = origin.create();
  });

  afterEach(() => {
    rmSync(root, { recursive: true, force: true });
  });

  it("records a head once and then rebuilds exactly that head", () => {
    origin.writeCase({ caseId: "quota" }, commits);

    const first = builder().build("quota", { record: true });
    const second = builder().build("quota");

    expect(second.headSha).toBe(first.headSha);
    expect(readFileSync(join(origin.casesDir, "quota", "case.json"), "utf8")).toContain(`"head_sha": "${first.headSha}"`);
  });

  it("leaves the workspace detached at a head whose parent is the base and whose message is the source commit's", () => {
    const built = recorded({ caseId: "quota" });
    const git = (...args: string[]): string => execFileSync("git", args, { cwd: built.workspace, encoding: "utf8" }).trim();

    expect(built.baseSha).toBe(commits.baseSha);
    expect(git("rev-parse", "HEAD")).toBe(built.headSha);
    expect(git("rev-parse", "HEAD^")).toBe(commits.baseSha);
    expect(git("rev-parse", "--abbrev-ref", "HEAD")).toBe("HEAD");
    expect(git("log", "-1", "--format=%B")).toBe("feat: rename the first entry\n\nThe second paragraph of the message.");
    expect(git("log", "-1", "--format=%an %ae %cn")).toBe("flight-rules-review eval eval@flight-rules-review.invalid flight-rules-review eval");
    expect(git("log", "-1", "--format=%at")).toBe(git("log", "-1", "--format=%ct", commits.sourceSha));
    expect(built.pull).toEqual({ title: "Rename the first entry", body: "Renames it." });
  });

  it("rebuilds the recorded head when the user's git configuration sets another commit encoding", () => {
    origin.writeCase({ caseId: "quota" }, commits);
    const emptyHome = mkdtempSync(join(root, "home-"));
    const recordedHead = builder({ home: emptyHome }).build("quota", { record: true }).headSha;
    const home = mkdtempSync(join(root, "home-"));
    writeFileSync(join(home, ".gitconfig"), "[i18n]\n\tcommitEncoding = ISO-8859-1\n");

    const rebuilt = builder({ home }).build("quota");

    expect(rebuilt.headSha).toBe(recordedHead);
    expect(execFileSync("git", ["cat-file", "commit", recordedHead], { cwd: rebuilt.workspace, encoding: "utf8" })).not.toMatch(/^encoding /m);
  });

  it("rejects a rebuilt head that differs from the recorded one", () => {
    origin.writeCase({ caseId: "quota", headSha: "1".repeat(40) }, commits);

    expect(() => builder().build("quota")).toThrow(HeadShaMismatchError);
  });

  it("rejects a patch that does not apply to the source commit", () => {
    origin.writeCase({ caseId: "quota", patch: commits.plantPatch.replace("-entry 15", "-entry 99") }, commits);

    expect(() => builder().build("quota", { record: true })).toThrow(PatchDoesNotApplyError);
  });

  it("rejects a base that is not the first parent of the source commit", () => {
    origin.writeCase({ caseId: "quota", baseSha: commits.sourceSha }, commits);

    expect(() => builder().build("quota", { record: true })).toThrow(BaseShaMismatchError);
  });

  it("rejects a source commit the origin does not have", () => {
    origin.writeCase({ caseId: "quota", sourceSha: "2".repeat(40) }, commits);

    expect(() => builder().build("quota", { record: true })).toThrow(SourceCommitUnreachableError);
  });

  it("keeps git's error when the cached clone cannot fetch a missing commit", () => {
    origin.writeCase({ caseId: "quota" }, commits);
    builder().build("quota", { record: true });
    rmSync(join(origin.remoteBaseUrl, LocalOriginRepository.repo), { recursive: true, force: true });
    origin.writeCase({ caseId: "other", sourceSha: "2".repeat(40) }, commits);

    expect(() => builder().build("other", { record: true })).toThrow(FetchFailedError);
    expect(() => builder().build("other", { record: true })).toThrow(/could not fetch acme\/widgets: .*fatal/s);
  });

  it("leaves no message file under the workspaces folder", () => {
    const built = recorded({ caseId: "quota" });

    expect(existsSync(`${built.workspace}.message`)).toBe(false);
  });

  it("rejects a repository that cannot be cloned", () => {
    origin.writeCase({ caseId: "quota" }, commits);

    expect(() => builder({ remoteBaseUrl: `${root}/nowhere/` }).build("quota", { record: true })).toThrow(CloneFailedError);
  });

  it("rejects an issue anchored on a line outside every changed hunk", () => {
    expect(() => recorded({ caseId: "quota", issues: [{ id: "i1", path: "quota.txt", line: 8, description: "d" }] })).toThrow(IssueAnchorOutsideDiffError);
  });

  it("accepts issues anchored on the lines on either side of a pure deletion", () => {
    const issue = (line: number) => ({ id: "i1", path: "quota.txt", line, description: "d" });

    expect(() => recorded({ caseId: "before", patch: deletionPatch, issues: [issue(9)] })).not.toThrow();
    expect(() => recorded({ caseId: "after", patch: deletionPatch, issues: [issue(10)] })).not.toThrow();
  });

  it("rejects an issue anchored far from a pure deletion", () => {
    expect(() => recorded({ caseId: "far", patch: deletionPatch, issues: [{ id: "i1", path: "quota.txt", line: 15, description: "d" }] })).toThrow(
      IssueAnchorOutsideDiffError,
    );
  });

  it("rejects an issue anchored past the end of its file", () => {
    expect(() => recorded({ caseId: "quota", issues: [{ id: "i1", path: "quota.txt", line: 21, description: "d" }] })).toThrow(IssueLineBeyondFileError);
  });

  it("rejects an issue anchored on a file that does not exist at head", () => {
    expect(() => recorded({ caseId: "quota", issues: [{ id: "i1", path: "gone.txt", line: 0, description: "d" }] })).toThrow(IssuePathMissingAtHeadError);
  });

  it("rejects a non-testing issue on a file the patch does not touch", () => {
    expect(() => recorded({ caseId: "quota", issues: [{ id: "i1", path: "README.md", line: 0, description: "d" }] })).toThrow(IssuePathUntouchedByPatchError);
  });

  it("accepts a missing-test issue anchored on a file the patch does not touch", () => {
    expect(() => recorded({ caseId: "quota", issues: [{ id: "i1", path: "README.md", line: 0, category: "testing", description: "d" }] })).not.toThrow();
  });

  it("rejects a patch that adds a marker naming the bug", () => {
    expect(() => recorded({ caseId: "quota", patch: patchedWith("entry fifteen // BUG") })).toThrow(PlantMarkerInPatchError);
  });

  it("accepts words that merely start with a marker", () => {
    expect(() => recorded({ caseId: "quota", patch: patchedWith("planted fifteen") })).not.toThrow();
  });
});
