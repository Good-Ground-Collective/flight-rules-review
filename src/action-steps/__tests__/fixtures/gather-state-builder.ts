import type { GatherState } from "#src/action-steps/models/gather-state/gather-state.js";
import { reviewFixtures } from "#src/review/__tests__/fixtures/review-fixtures.js";

/** Builds gather states like the gather step saves them. */
export class GatherStateBuilder {
  state(overrides: Partial<GatherState> = {}): GatherState {
    return {
      prNumber: 7,
      headSha: reviewFixtures.HEAD,
      botId: reviewFixtures.BOT.id,
      run: true,
      skipReason: "",
      incompleteReason: "",
      trustedRef: "c".repeat(40),
      charters: ["coding-charter"],
      tierA: ["M-1"],
      requireFileCoverage: false,
      passes: [{ id: "primary", role: "primary", promptFile: "/out/prompts/primary.md", model: "claude-opus-5-5", maxTurns: 100 }],
      changedPaths: [],
      policy: { owners: { "*": ["owner"] }, requireMapping: false },
      recovered: {
        summaryCommentId: null,
        state: undefined,
        records: [],
        informational: [],
        unrecovered: [],
        stateUnreadable: false,
        problems: [],
        notes: [],
      },
      summaryUrl: "https://github.com/o/r/pull/7",
      changesSinceReview: null,
      ...overrides,
    };
  }
}

export const gatherStates = new GatherStateBuilder();
