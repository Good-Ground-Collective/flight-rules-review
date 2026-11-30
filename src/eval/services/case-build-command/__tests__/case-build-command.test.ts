import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { ProcessEvalEnvironment } from "#src/config/services/eval-environment/eval-environment.js";
import { CaseBuildUsageError } from "#src/eval/services/case-build-command/case-build-command-errors.js";
import { PlantedCaseBuildCommand } from "#src/eval/services/case-build-command/case-build-command.js";
import { LocalOriginRepository } from "#src/eval/services/case-builder/__tests__/fixtures/local-origin-repository.js";

describe("PlantedCaseBuildCommand", () => {
  let root: string;
  let origin: LocalOriginRepository;
  let lines: string[];

  const command = () =>
    new PlantedCaseBuildCommand({
      casesDirectory: origin.casesDir,
      environment: {
        evalInput: () => ({ ...new ProcessEvalEnvironment().evalInput(), EVAL_CACHE_DIR: origin.cacheDir }),
      },
      report: (line) => lines.push(line),
    });

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), "case-build-command-"));
    origin = new LocalOriginRepository({ root });
    origin.writeCase({ caseId: "quota" }, origin.create());
    mkdirSync(join(origin.cacheDir, "clones"), { recursive: true });
    execFileSync("git", ["clone", "-q", "--no-checkout", join(root, "remote", LocalOriginRepository.repo), join(origin.cacheDir, "clones", "acme__widgets")]);
    lines = [];
  });

  afterEach(() => {
    rmSync(root, { recursive: true, force: true });
  });

  it("records the named case and then reproduces it with --all", () => {
    command().run(["quota", "--record"]);
    command().run(["--all"]);

    const head = /"head_sha": "([0-9a-f]{40})"/.exec(readFileSync(join(origin.casesDir, "quota", "case.json"), "utf8"))![1];
    expect(lines).toEqual([`quota recorded ${head} ${join(origin.cacheDir, "workspaces", "quota")}`, `quota reproduced ${head} ${join(origin.cacheDir, "workspaces", "quota")}`]);
  });

  it("rejects an unknown flag with a message that names it", () => {
    expect(() => command().run(["--all", "--recrod"])).toThrow(CaseBuildUsageError);
    expect(() => command().run(["--all", "--recrod"])).toThrow(/--recrod/);
  });

  it("rejects --all together with case ids", () => {
    expect(() => command().run(["--all", "quota"])).toThrow(CaseBuildUsageError);
  });

  it("rejects a request that names no case", () => {
    expect(() => command().run(["--record"])).toThrow(CaseBuildUsageError);
  });
});
