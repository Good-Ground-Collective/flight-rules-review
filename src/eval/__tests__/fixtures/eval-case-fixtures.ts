import type { HistoricGather } from "#src/action-steps/models/historic-gather/historic-gather.js";
import type { BuiltCase } from "#src/eval/models/built-case/built-case.js";
import type { PlantedCase } from "#src/eval/schemas/planted-case/planted-case-schema.js";
import type { ReviewSourceRequest } from "#src/eval/services/review-sources/review-source.js";

/** Builds the planted case, built checkout and gathered context that eval tests review. */
export class EvalCaseFixtures {
  readonly HEAD = "c".repeat(40);
  readonly BASE = "b".repeat(40);

  plantedCase(overrides: { id?: string; issues?: PlantedCase["eval"]["issues"] } = {}): PlantedCase {
    return {
      eval: {
        id: overrides.id ?? "case-a",
        repo: "Good-Ground-Collective/dash",
        base_sha: this.BASE,
        head_sha: this.HEAD,
        dataset: "planted-bugs-v1",
        exhaustive: false,
        issues: overrides.issues ?? [{ id: "swallowed", path: "src/a.ts", line: 3, severity: "critical", category: "correctness", description: "Swallows every error.\nOnly one kind means revoked." }],
      },
      source: { commitSha: "d".repeat(40), pullNumber: 1, license: "MIT" },
      plant: { patch: "plant.patch", classes: ["swallowed-error"] },
      pull: { title: "A title", body: "A body" },
    };
  }

  built(): BuiltCase {
    return { workspace: "/work/case-a", baseSha: this.BASE, headSha: this.HEAD, pull: { title: "A title", body: "A body" } };
  }

  gathered(overrides: Partial<HistoricGather> = {}): HistoricGather {
    return {
      headSha: this.HEAD,
      baseSha: this.BASE,
      mergeBase: this.BASE,
      trustedRef: this.BASE,
      contextDir: "/out/case-a/0/context",
      prompt: "Review it.",
      schema: { type: "object" },
      charters: [],
      tierA: [],
      requireFileCoverage: false,
      changedPaths: [],
      changedLines: 4,
      incompleteReason: "",
      ...overrides,
    };
  }

  request(overrides: { plantedCase?: PlantedCase; gathered?: HistoricGather } = {}): ReviewSourceRequest {
    return { plantedCase: overrides.plantedCase ?? this.plantedCase(), built: this.built(), gathered: overrides.gathered ?? this.gathered(), run: 0 };
  }
}

export const evalCaseFixtures = new EvalCaseFixtures();
