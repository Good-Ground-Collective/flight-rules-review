import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { EvalIssue, JudgeVerdict } from "@good-ground-collective/flight-rules/review/eval";
import { afterAll, describe, expect, it } from "vitest";
import type { CostedJudge } from "#src/eval/services/judge/costed-judge.js";
import { JudgeFailedError } from "#src/eval/services/judge/judge-errors.js";
import { RecordingJudge } from "#src/eval/services/judge/recording-judge.js";
import { reviewFixtures } from "#src/review/__tests__/fixtures/review-fixtures.js";

describe("RecordingJudge", () => {
  const root = mkdtempSync(join(tmpdir(), "recording-judge-"));
  const issue: EvalIssue = { id: "swallowed", path: "src/a.ts", line: 3, description: "d" };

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

  it("returns the inner verdict and appends one line per judgement", async () => {
    const file = join(root, "nested", "judgements.jsonl");
    const judge = new RecordingJudge({ judge: verdicts({ same: true, reason: "yes" }, { same: false, reason: "no" }), file });

    expect(await judge.judge(issue, reviewFixtures.newFinding())).toEqual({ same: true, reason: "yes" });
    await judge.judge(issue, reviewFixtures.newFinding({ line: 9 }));

    const lines = readFileSync(file, "utf8").trimEnd().split("\n").map((line) => JSON.parse(line));
    expect(lines).toEqual([
      { issue_id: "swallowed", issue_path: "src/a.ts", issue_line: 3, finding_path: "src/a.ts", finding_line: 3, finding_subject: "Validate the input before use", same: true, reason: "yes" },
      { issue_id: "swallowed", issue_path: "src/a.ts", issue_line: 3, finding_path: "src/a.ts", finding_line: 9, finding_subject: "Validate the input before use", same: false, reason: "no" },
    ]);
  });

  it("reports the cost of the judge it wraps", () => {
    expect(new RecordingJudge({ judge: verdicts(), file: join(root, "cost.jsonl") }).spentUsd()).toBe(0.5);
  });

  it("records nothing when the inner judge fails", async () => {
    const file = join(root, "failed", "judgements.jsonl");

    await expect(new RecordingJudge({ judge: verdicts(), file }).judge(issue, reviewFixtures.newFinding())).rejects.toThrow(JudgeFailedError);

    expect(existsSync(file)).toBe(false);
  });
});
