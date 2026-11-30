import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { EvalIssue, JudgeVerdict } from "@good-ground-collective/flight-rules/review/eval";
import { afterAll, describe, expect, it } from "vitest";
import type { CostedJudge } from "#src/eval/services/judge/costed-judge.js";
import { JudgeFailedError, JudgementCaseMissingError } from "#src/eval/services/judge/judge-errors.js";
import { RecordingJudge } from "#src/eval/services/judge/recording-judge.js";
import { reviewFixtures } from "#src/review/__tests__/fixtures/review-fixtures.js";

describe("RecordingJudge", () => {
  const root = mkdtempSync(join(tmpdir(), "recording-judge-"));
  const issue: EvalIssue = { id: "swallowed", path: "src/a.ts", line: 3, description: "readAsPerson swallows every error." };
  const origin = { dataset: "planted-bugs-v1", caseId: "case-a", run: 2 };
  const provenance = { judgeModel: "jm", judgePromptSha256: "abc123" };

  const verdicts = (...queue: JudgeVerdict[]): CostedJudge => ({
    spentUsd: () => 0.5,
    judge: async () => {
      const next = queue.shift();
      if (next === undefined) throw new JudgeFailedError({ issueId: issue.id, detail: "no verdict queued" });
      return next;
    },
  });

  afterAll(() => {
    rmSync(root, { recursive: true, force: true });
  });

  it("returns the inner verdict and appends one line per judgement with its case, full text and judge", async () => {
    const file = join(root, "nested", "judgements.jsonl");
    const judge = new RecordingJudge({ judge: verdicts({ same: true, reason: "yes" }, { same: false, reason: "no" }), file, ...provenance });
    judge.enterCase(origin);

    expect(await judge.judge(issue, reviewFixtures.newFinding())).toEqual({ same: true, reason: "yes" });
    await judge.judge(issue, reviewFixtures.newFinding({ line: 9 }));
    judge.commitCase();

    const lines = readFileSync(file, "utf8").trimEnd().split("\n").map((line) => JSON.parse(line));
    const expected = {
      dataset: "planted-bugs-v1",
      case_id: "case-a",
      run: 2,
      issue_id: "swallowed",
      issue_path: "src/a.ts",
      issue_line: 3,
      issue_description: "readAsPerson swallows every error.",
      finding_path: "src/a.ts",
      finding_subject: "Validate the input before use",
      finding_discussion: "Unvalidated input reaches the query.",
      finding_details: "Parse the input with the schema in src/a.ts:3 and add a test.",
      judge_model: "jm",
      judge_prompt_sha256: "abc123",
    };
    expect(lines).toEqual([
      { ...expected, finding_line: 3, same: true, reason: "yes" },
      { ...expected, finding_line: 9, same: false, reason: "no" },
    ]);
  });

  it("files verdicts under the case entered last", async () => {
    const file = join(root, "cases", "judgements.jsonl");
    const judge = new RecordingJudge({ judge: verdicts({ same: true, reason: "a" }, { same: true, reason: "b" }), file, ...provenance });

    judge.enterCase(origin);
    await judge.judge(issue, reviewFixtures.newFinding());
    judge.commitCase();
    judge.enterCase({ dataset: "planted-bugs-v1", caseId: "case-b", run: 0 });
    await judge.judge(issue, reviewFixtures.newFinding());
    judge.commitCase();

    const lines = readFileSync(file, "utf8").trimEnd().split("\n").map((line) => JSON.parse(line));
    expect(lines.map((line) => [line.case_id, line.run])).toEqual([["case-a", 2], ["case-b", 0]]);
  });

  it("reports the cost of the judge it wraps", () => {
    expect(new RecordingJudge({ judge: verdicts(), file: join(root, "cost.jsonl"), ...provenance }).spentUsd()).toBe(0.5);
  });

  it("records nothing when the inner judge fails", async () => {
    const file = join(root, "failed", "judgements.jsonl");
    const judge = new RecordingJudge({ judge: verdicts(), file, ...provenance });
    judge.enterCase(origin);

    await expect(judge.judge(issue, reviewFixtures.newFinding())).rejects.toThrow(JudgeFailedError);
    judge.commitCase();

    expect(existsSync(file)).toBe(false);
  });

  it("drops the verdicts of a case that was never committed, as when a later judgement of the run failed", async () => {
    const file = join(root, "invalidated", "judgements.jsonl");
    const judge = new RecordingJudge({ judge: verdicts({ same: true, reason: "kept-out" }, { same: false, reason: "kept" }), file, ...provenance });

    judge.enterCase(origin);
    await judge.judge(issue, reviewFixtures.newFinding());
    judge.enterCase({ dataset: "planted-bugs-v1", caseId: "case-b", run: 0 });
    await judge.judge(issue, reviewFixtures.newFinding());
    judge.commitCase();

    const lines = readFileSync(file, "utf8").trimEnd().split("\n").map((line) => JSON.parse(line));
    expect(lines.map((line) => [line.case_id, line.reason])).toEqual([["case-b", "kept"]]);
  });

  it("refuses to record a verdict before a case was entered", async () => {
    const file = join(root, "no-case", "judgements.jsonl");
    const judge = new RecordingJudge({ judge: verdicts({ same: true, reason: "yes" }), file, ...provenance });

    await expect(judge.judge(issue, reviewFixtures.newFinding())).rejects.toThrow(JudgementCaseMissingError);

    expect(existsSync(file)).toBe(false);
  });
});
