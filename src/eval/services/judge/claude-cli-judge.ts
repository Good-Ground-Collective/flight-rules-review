import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { EvalIssue, JudgeVerdict } from "@good-ground-collective/flight-rules/review/eval";
import type { NewFinding } from "@good-ground-collective/flight-rules/review";
import { z } from "zod";
import type { JudgedFinding } from "#src/eval/models/judged-finding/judged-finding.js";
import { ExecFileClaudeProcess } from "#src/eval/services/claude-process/claude-process.js";
import type { CostedJudge } from "#src/eval/services/judge/costed-judge.js";
import { JudgeFailedError, JudgeUsageLimitError } from "#src/eval/services/judge/judge-errors.js";
import { REVIEWER_ALLOWED_TOOLS, REVIEWER_DISALLOWED_TOOLS } from "#src/review/result/models/reviewer-session/reviewer-session.js";
import { usageLimitDetector } from "#src/review/result/services/usage-limit/usage-limit-detector.js";

const JudgeVerdictSchema = z.object({ same: z.boolean(), reason: z.string() });

const JudgeEnvelopeSchema = z.string().transform((text, context) => {
  try {
    return z.record(z.string(), z.unknown()).parse(JSON.parse(text));
  } catch {
    context.issues.push({ code: "custom", message: "the judge printed no JSON result", input: text });
    return z.NEVER;
  }
});

const ClaudeCliJudgePropsSchema = z.object({
  claudeBin: z.string().min(1),
  model: z.string().min(1),
  kitHome: z.string().min(1).describe("The directory holding `prompts/judge.md`."),
  maxTurns: z.number().int().positive().default(5).describe("A small budget: the judge answers from the quoted text and reads nothing."),
  timeoutMs: z.number().int().positive().default(180_000),
});
export type ClaudeCliJudgeProps = z.input<typeof ClaudeCliJudgePropsSchema>;

/**
 * Asks Claude, with every tool disallowed, whether a review finding describes the same defect as a known issue. It adds up
 * the cost its result messages report; a call that timed out or printed no result message is not counted.
 */
export class ClaudeCliJudge implements CostedJudge {
  private static readonly verdictSchema = {
    type: "object",
    properties: { same: { type: "boolean" }, reason: { type: "string" } },
    required: ["same", "reason"],
    additionalProperties: false,
  };

  private readonly props: z.output<typeof ClaudeCliJudgePropsSchema>;
  private spent = 0;

  constructor(props: ClaudeCliJudgeProps) {
    this.props = ClaudeCliJudgePropsSchema.parse(props);
  }

  spentUsd(): number {
    return this.spent;
  }

  async judge(issue: EvalIssue, finding: NewFinding): Promise<JudgeVerdict> {
    return this.judgeFinding(issue, finding);
  }

  /** Judges a finding known only by what the judge reads, such as one restored from a labelled pair. */
  async judgeFinding(issue: EvalIssue, finding: JudgedFinding): Promise<JudgeVerdict> {
    const { claudeBin, model, maxTurns, timeoutMs } = this.props;
    const output = await new ExecFileClaudeProcess({ claudeBin }).run({
      args: [
        "-p",
        "--output-format",
        "json",
        "--model",
        model,
        "--max-turns",
        String(maxTurns),
        "--json-schema",
        JSON.stringify(ClaudeCliJudge.verdictSchema),
        "--tools",
        "",
        "--disallowed-tools",
        [...REVIEWER_ALLOWED_TOOLS, ...REVIEWER_DISALLOWED_TOOLS].join(","),
        "--setting-sources",
        "project,local",
      ],
      stdin: this.prompt(issue, finding),
      timeoutMs,
    });
    if (output.timedOut) throw new JudgeFailedError({ issueId: issue.id, detail: "the judge call outlived its wall-clock limit" });

    const envelope = JudgeEnvelopeSchema.safeParse(output.stdout);
    if (!envelope.success) throw new JudgeFailedError({ issueId: issue.id, detail: "the judge printed no JSON result" });

    const cost = z.number().nonnegative().safeParse(envelope.data.total_cost_usd);
    if (cost.success) this.spent += cost.data;

    const usageLimit = usageLimitDetector.detect([envelope.data]);
    if (usageLimit !== undefined) throw new JudgeUsageLimitError({ issueId: issue.id, usageLimit });

    const verdict = JudgeVerdictSchema.safeParse(envelope.data.structured_output);
    if (!verdict.success) throw new JudgeFailedError({ issueId: issue.id, detail: "the judge returned no {same, reason} output" });
    return verdict.data;
  }

  private prompt(issue: EvalIssue, finding: JudgedFinding): string {
    const quotedIssue = { id: issue.id, path: issue.path, start_line: issue.start_line, line: issue.line, description: issue.description };
    const quotedFinding = {
      path: finding.path,
      start_line: finding.start_line,
      line: finding.line,
      subject: finding.subject,
      discussion: finding.discussion,
      details: finding.details,
    };
    return readFileSync(join(this.props.kitHome, "prompts", "judge.md"), "utf8")
      .replace(/\{\{(ISSUE|FINDING)\}\}/g, (_marker, name: string) => JSON.stringify(name === "ISSUE" ? quotedIssue : quotedFinding, null, 2));
  }
}
