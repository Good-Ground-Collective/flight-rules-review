import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { HistoricGather } from "#src/action-steps/models/historic-gather/historic-gather.js";
import type { PassPlan } from "#src/action-steps/schemas/pass-plan/pass-plan-schema.js";
import type { BuiltCase } from "#src/eval/models/built-case/built-case.js";
import type { PlantedCase } from "#src/eval/schemas/planted-case/planted-case-schema.js";
import type { ReviewSourceRequest } from "#src/eval/services/review-sources/review-source.js";
import type { ReviewLens } from "#src/review/result/schemas/review-lens/review-lens-schema.js";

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

  /** The primary pass, then one lens pass per lens, each with a prompt file that says which pass it is. */
  passes(lenses: ReviewLens[] = []): PassPlan {
    const directory = mkdtempSync(join(tmpdir(), "eval-passes-"));
    const pass = (id: string, lens: ReviewLens | undefined, prompt: string): PassPlan[number] => {
      const promptFile = join(directory, `${id}.md`);
      writeFileSync(promptFile, prompt);
      return { id, role: lens === undefined ? "primary" : "lens", ...(lens === undefined ? {} : { lens }), promptFile, model: lens === undefined ? "claude-opus-5-5" : "claude-lens", maxTurns: lens === undefined ? 100 : 40 };
    };

    return [pass("primary", undefined, "Review it."), ...lenses.map((lens, index) => pass(`lens-${index + 1}`, lens, `Review it as ${lens}.`))];
  }

  gathered(overrides: Partial<HistoricGather> = {}): HistoricGather {
    return {
      headSha: this.HEAD,
      baseSha: this.BASE,
      mergeBase: this.BASE,
      trustedRef: this.BASE,
      contextDir: "/out/case-a/0/context",
      passes: this.passes(),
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
