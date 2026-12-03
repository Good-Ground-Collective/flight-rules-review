import { join } from "node:path";
import { z } from "zod";
import { PassSettingsSchema } from "#src/action-steps/schemas/pass-settings/pass-settings-schema.js";
import type { HistoricGather } from "#src/action-steps/models/historic-gather/historic-gather.js";
import { GitHistoricReviewContextGatherer } from "#src/action-steps/services/historic-gathering/historic-review-context-gatherer.js";
import type { BuiltCase } from "#src/eval/models/built-case/built-case.js";
import type { PlantedCase } from "#src/eval/schemas/planted-case/planted-case-schema.js";

export interface CaseContextRequest {
  plantedCase: PlantedCase;
  built: BuiltCase;
  /** The zero-based repeat; each repeat gets its own context directory. */
  run: number;
}

/** Writes the context a reviewer reads for one repeat of a built case. */
export interface CaseContextGatherer {
  /** Gathers from git alone: the reviewer is shown the case's stored title and body, never a real pull request. */
  gather(request: CaseContextRequest): HistoricGather;
}

const GitCaseContextGathererPropsSchema = z.object({
  kitHome: z.string().min(1).describe("The directory holding `prompts/`, `flight-rules/` and the contracts."),
  outDir: z.string().min(1).describe("Absolute; the reviewer is pointed at the context directory from the case worktree."),
  contextPath: z.string().min(1).describe("The repository's own review rules file, read at each case's base."),
  maxChangedLines: z.number().int().positive(),
  requireFileCoverage: z.boolean().describe("Ask each case's reviewer for file coverage and require it, as the action's `require-file-coverage` input does."),
  passSettings: PassSettingsSchema.describe("The primary pass and the lens passes each case gets."),
});
export type GitCaseContextGathererProps = z.input<typeof GitCaseContextGathererPropsSchema>;

/** Gathers into `<outDir>/<case>/<run>/context` with the historic gatherer. */
export class GitCaseContextGatherer implements CaseContextGatherer {
  private readonly props: z.output<typeof GitCaseContextGathererPropsSchema>;

  constructor(props: GitCaseContextGathererProps) {
    this.props = GitCaseContextGathererPropsSchema.parse(props);
  }

  gather(request: CaseContextRequest): HistoricGather {
    const { plantedCase, built, run } = request;
    return new GitHistoricReviewContextGatherer({
      workspace: built.workspace,
      baseSha: built.baseSha,
      headSha: built.headSha,
      repository: plantedCase.eval.repo,
      kitHome: this.props.kitHome,
      outDir: join(this.props.outDir, plantedCase.eval.id, String(run)),
      contextPath: this.props.contextPath,
      maxChangedLines: this.props.maxChangedLines,
      title: built.pull.title,
      body: built.pull.body,
      requireFileCoverage: this.props.requireFileCoverage,
      passSettings: this.props.passSettings,
    }).gather();
  }
}
