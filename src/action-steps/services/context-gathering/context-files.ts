import { writeFileSync } from "node:fs";
import { join } from "node:path";
import type { LoadedReviewPolicy, RepositoryReviewContext } from "@good-ground-collective/flight-rules/review";
import { z } from "zod";
import {
  ConversationFileSchema,
  PriorFindingsFileSchema,
  PullRequestFileSchema,
  TierAFileSchema,
  type ConversationFileInput,
  type PriorFindingsFileInput,
  type PullRequestFileInput,
} from "#src/action-steps/schemas/context-files/context-file-schemas.js";
import type { CommenterAuthority } from "#src/authority/models/policy/authority-policy.js";
import type { ChecksFileContent } from "#src/ci/services/checks-file/checks-file.js";

export interface HistoryFile {
  path: string;
  log: string;
}

export interface ChangeHistoryInput {
  mergeBase: string;
  headSha: string;
  commitLog: string;
  files: HistoryFile[];
}

export interface RepositoryRulesInput {
  trustedRef: string;
  defaultBranch: string;
  rules: RepositoryReviewContext;
}

export interface AuthorityInput {
  policyDescription: string;
  commenters: CommenterAuthority[];
}

/** The files the reviewer reads, which are the only view of the pull request it is given. */
export interface ContextFiles {
  writeDiff(patch: string): void;
  writeHistory(input: ChangeHistoryInput): void;
  /** The review method, findings contract and charters, plus the Tier A mandates the reviewer must account for. */
  writeReviewMaterials(policy: LoadedReviewPolicy): void;
  writeRepositoryRules(input: RepositoryRulesInput): void;
  writePriorFindings(input: PriorFindingsFileInput): void;
  writeConversation(input: ConversationFileInput): void;
  writePullRequest(input: PullRequestFileInput): void;
  writeChecks(content: ChecksFileContent): void;
  writeAuthority(input: AuthorityInput): void;
}

const ReviewerContextFilesPropsSchema = z.object({
  directory: z.string().describe("The directory the reviewer is given read access to."),
});
export type ReviewerContextFilesProps = z.input<typeof ReviewerContextFilesPropsSchema>;

/** Context files in the formats `prompts/reviewer.md` tells the reviewer to read: JSON keys are snake_case like the findings contract. */
export class ReviewerContextFiles implements ContextFiles {
  private readonly props: z.output<typeof ReviewerContextFilesPropsSchema>;

  constructor(props: ReviewerContextFilesProps) {
    this.props = ReviewerContextFilesPropsSchema.parse(props);
  }

  writeDiff(patch: string): void {
    this.write("diff.patch", `${patch}\n`);
  }

  writeHistory(input: ChangeHistoryInput): void {
    const lines = [
      `# Commits in this PR (${input.mergeBase.slice(0, 12)}..${input.headSha.slice(0, 12)})`,
      input.commitLog,
      "",
      "# Recent history of each changed file before this PR",
      ...input.files.map((file) => `## ${file.path}\n${file.log || "(no history)"}`),
    ];
    this.write("history.txt", `${lines.join("\n")}\n`);
  }

  writeReviewMaterials(policy: LoadedReviewPolicy): void {
    this.write("method.md", policy.method);
    this.write("contract.md", policy.contract);
    this.write("charters.md", policy.charter);
    const charters = policy.charters.map((charter) => ({
      charter: charter.id,
      language: charter.language,
      appliesTo: charter.appliesTo,
      tierA: charter.tierA,
    }));
    this.writeJson("tier-a.json", TierAFileSchema.parse(charters));
  }

  writeRepositoryRules(input: RepositoryRulesInput): void {
    const { rules } = input;
    const lines = [
      `# Repository rules at trusted commit ${input.trustedRef} (${input.defaultBranch})`,
      "",
      rules.missing.length > 0 ? `Missing: ${rules.missing.join(", ")}` : "Missing: none",
      ...rules.sources.map((source) => `\n## ${source.path}\n\n${source.contents}`),
    ];
    this.write("repo-rules.md", lines.join("\n"));
  }

  writePriorFindings(input: PriorFindingsFileInput): void {
    this.writeJson("prior-findings.json", PriorFindingsFileSchema.parse(input));
  }

  writeConversation(input: ConversationFileInput): void {
    this.writeJson("conversation.json", ConversationFileSchema.parse(input));
  }

  writePullRequest(input: PullRequestFileInput): void {
    this.writeJson("pull-request.json", PullRequestFileSchema.parse(input));
  }

  writeChecks(content: ChecksFileContent): void {
    this.writeJson("checks.json", content);
  }

  writeAuthority(input: AuthorityInput): void {
    const commenters = input.commenters
      .map((entry) => `- @${entry.login} (id ${entry.id}): ${entry.human ? "human" : "bot"}, ${entry.decides ? "can decide" : "cannot decide"} (${entry.basis})`)
      .join("\n");
    this.write("authority.md", `${input.policyDescription}\n\nCommenters:\n${commenters}\n`);
  }

  private write(name: string, contents: string): void {
    writeFileSync(join(this.props.directory, name), contents);
  }

  private writeJson(name: string, value: unknown): void {
    this.write(name, JSON.stringify(value, null, 2));
  }
}
