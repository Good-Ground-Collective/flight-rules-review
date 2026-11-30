import { parseArgs } from "node:util";
import { z } from "zod";
import type { EvalEnvironment } from "#src/config/services/eval-environment/eval-environment.js";
import { CaseBuildUsageError } from "#src/eval/services/case-build-command/case-build-command-errors.js";
import { CachedClonePlantedCaseBuilder } from "#src/eval/services/case-builder/planted-case-builder.js";
import { DirectoryCaseStore } from "#src/eval/services/case-store/case-store.js";

/** Rebuilds planted cases named on a command line. */
export interface CaseBuildCommand {
  /** Builds the requested cases and reports one line each; throws `CaseBuildUsageError` for arguments it does not accept. */
  run(argv: string[]): void;
}

const CaseBuildRequestSchema = z
  .object({ all: z.boolean().default(false), record: z.boolean().default(false), caseIds: z.array(z.string().min(1)) })
  .refine((request) => request.all !== request.caseIds.length > 0, { message: "name at least one case id or pass --all, not both" });

const PlantedCaseBuildCommandPropsSchema = z.object({
  casesDirectory: z.string().min(1).describe("The folder holding one subfolder per planted case."),
  environment: z.custom<EvalEnvironment>((value) => typeof value === "object" && value !== null).describe("Where the cache directory and git passthrough come from."),
  report: z.custom<(line: string) => void>((value) => typeof value === "function").describe("Receives one line per built case."),
});
export type PlantedCaseBuildCommandProps = z.input<typeof PlantedCaseBuildCommandPropsSchema>;

/** The `eval:build` command: parses its arguments and builds each requested case in a cached clone. */
export class PlantedCaseBuildCommand implements CaseBuildCommand {
  private readonly props: z.output<typeof PlantedCaseBuildCommandPropsSchema>;

  constructor(props: PlantedCaseBuildCommandProps) {
    this.props = PlantedCaseBuildCommandPropsSchema.parse(props);
  }

  run(argv: string[]): void {
    const { all, record, caseIds } = this.parse(argv);
    const store = new DirectoryCaseStore({ directory: this.props.casesDirectory });
    const { EVAL_CACHE_DIR, PATH, HOME } = this.props.environment.evalInput();
    const builder = new CachedClonePlantedCaseBuilder({
      store,
      cacheDir: EVAL_CACHE_DIR,
      gitPassthrough: { PATH, HOME },
    });

    for (const caseId of all ? store.ids() : caseIds) {
      const built = builder.build(caseId, { record });
      this.props.report(`${caseId} ${record ? "recorded" : "reproduced"} ${built.headSha} ${built.workspace}`);
    }
  }

  private parse(argv: string[]): z.output<typeof CaseBuildRequestSchema> {
    let parsed: { values: { all?: boolean; record?: boolean }; positionals: string[] };
    try {
      parsed = parseArgs({ args: argv, options: { all: { type: "boolean" }, record: { type: "boolean" } }, allowPositionals: true, strict: true });
    } catch (error) {
      throw new CaseBuildUsageError({ detail: error instanceof Error ? error.message : String(error) });
    }

    const request = CaseBuildRequestSchema.safeParse({ ...parsed.values, caseIds: parsed.positionals });
    if (!request.success) throw new CaseBuildUsageError({ detail: z.prettifyError(request.error) });
    return request.data;
  }
}
