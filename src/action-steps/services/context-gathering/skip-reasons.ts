import type { PullSnapshot } from "#src/pull-request/models/wire/pull-request-wire.js";

export interface SkipReasonInput {
  snapshot: PullSnapshot;
  repo: string;
  skipLabel: string;
  expectedHeadSha: string;
}

/** Decides whether a pull request should not be reviewed at all. */
export interface SkipReasons {
  /** The first reason to skip, or an empty string when the pull request should be reviewed. */
  reasonFor(input: SkipReasonInput): string;
}

/** Skips closed, draft and fork pull requests, labelled ones, and events that ran for an older head. */
export class PullSkipReasons implements SkipReasons {
  reasonFor(input: SkipReasonInput): string {
    const pull = input.snapshot.pull;
    const { skipLabel, expectedHeadSha } = input;

    if (pull.state !== "open") return `PR #${pull.number} is not open`;
    if (pull.draft) return `PR #${pull.number} is a draft`;
    if (pull.head.repo?.full_name !== input.repo) return `PR #${pull.number} comes from a fork`;
    if (skipLabel !== "" && pull.labels.some((label) => label.name === skipLabel))
      return `PR #${pull.number} has the \`${skipLabel}\` label`;
    if (expectedHeadSha !== "" && expectedHeadSha !== pull.head.sha)
      return `stale event: it ran for ${expectedHeadSha.slice(0, 7)} but the PR head is ${pull.head.sha.slice(0, 7)}`;
    return "";
  }
}

export const skipReasons: SkipReasons = new PullSkipReasons();
