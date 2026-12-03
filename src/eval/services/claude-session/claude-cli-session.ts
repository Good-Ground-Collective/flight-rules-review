import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { z } from "zod";
import { StreamTranscriptSchema } from "#src/eval/schemas/stream-transcript/stream-transcript-schema.js";
import { ExecFileClaudeProcess } from "#src/eval/services/claude-process/claude-process.js";
import { REVIEWER_ALLOWED_TOOLS, REVIEWER_DISALLOWED_TOOLS } from "#src/review/result/models/reviewer-session/reviewer-session.js";

const ReviewerSessionRequestSchema = z.object({
  caseId: z.string().min(1),
  run: z.number().int().min(0),
  passId: z.string().min(1).describe("Names the pass's transcript, `<passId>.json`."),
  model: z.string().min(1),
  maxTurns: z.number().int().positive(),
  workspace: z.string().min(1).describe("The case worktree the session runs from."),
  contextDir: z.string().min(1).describe("The directory the reviewer reads its context from, added to the session."),
  prompt: z.string().min(1),
  schema: z.record(z.string(), z.unknown()).describe("The JSON Schema the structured review must satisfy."),
});
export type ReviewerSessionRequest = z.input<typeof ReviewerSessionRequestSchema>;

export interface ReviewerSessionRun {
  /** The pass's transcript: a JSON array of the session's messages, in the form the action's post step reads. */
  executionFile: string;
  /** True when the wall-clock limit interrupted the session. */
  timedOut: boolean;
}

/** Runs one review pass on one case the way the action's Claude steps do and keeps the transcript. */
export interface ReviewerSession {
  run(request: ReviewerSessionRequest): Promise<ReviewerSessionRun>;
}

const ClaudeCliSessionPropsSchema = z.object({
  claudeBin: z.string().min(1),
  timeoutMs: z.number().int().positive().describe("Wall-clock limit for one session."),
  outDir: z.string().min(1).describe("Holds `<case>/<run>/<passId>.json` for every session."),
});
export type ClaudeCliSessionProps = z.input<typeof ClaudeCliSessionPropsSchema>;

/**
 * A review pass as a `claude -p` call with the pass's model and turn budget and the action's context directory, schema and tool lists.
 * Local and project settings are the only settings read, so the user's own settings and memory never leak in, and
 * `--bare` is never used because it ignores the OAuth token.
 */
export class ClaudeCliSession implements ReviewerSession {
  private readonly props: z.output<typeof ClaudeCliSessionPropsSchema>;

  constructor(props: ClaudeCliSessionProps) {
    this.props = ClaudeCliSessionPropsSchema.parse(props);
  }

  async run(request: ReviewerSessionRequest): Promise<ReviewerSessionRun> {
    const { caseId, run, passId, model, maxTurns, workspace, contextDir, prompt, schema } = ReviewerSessionRequestSchema.parse(request);
    const { claudeBin, timeoutMs, outDir } = this.props;

    const output = await new ExecFileClaudeProcess({ claudeBin }).run({
      args: [
        "-p",
        "--output-format",
        "stream-json",
        "--verbose",
        "--model",
        model,
        "--max-turns",
        String(maxTurns),
        "--add-dir",
        contextDir,
        "--json-schema",
        JSON.stringify(schema),
        "--allowed-tools",
        REVIEWER_ALLOWED_TOOLS.join(","),
        "--disallowed-tools",
        REVIEWER_DISALLOWED_TOOLS.join(","),
        "--setting-sources",
        "project,local",
      ],
      stdin: prompt,
      cwd: workspace,
      timeoutMs,
    });

    const runDir = join(outDir, caseId, String(run));
    mkdirSync(runDir, { recursive: true });
    const executionFile = join(runDir, `${passId}.json`);
    writeFileSync(executionFile, JSON.stringify(StreamTranscriptSchema.parse(output.stdout)));
    return { executionFile, timedOut: output.timedOut };
  }
}
