import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { z } from "zod";
import { PlantedCaseJsonSchema, type PlantedCase } from "#src/eval/schemas/planted-case/planted-case-schema.js";
import {
  CaseIdMismatchError,
  CaseManifestInvalidError,
  HeadShaFieldMissingError,
  UnknownCaseError,
} from "#src/eval/services/case-store/case-store-errors.js";

/** The planted-bug cases of one dataset. */
export interface CaseStore {
  /** The ids of every case directory, sorted. */
  ids(): string[];
  /** Loads and validates one case; its manifest id must equal its directory name. */
  load(caseId: string): PlantedCase;
  /** The absolute path of the case's patch file. */
  patchPath(caseId: string): string;
  /** Replaces the manifest's `head_sha` in place so the rest of the file keeps its formatting. */
  recordHeadSha(caseId: string, headSha: string): void;
}

const DirectoryCaseStorePropsSchema = z.object({
  directory: z.string().min(1).describe("The folder holding one subfolder per case."),
});
export type DirectoryCaseStoreProps = z.input<typeof DirectoryCaseStorePropsSchema>;

/** Cases stored as `<directory>/<id>/case.json` and `plant.patch`. */
export class DirectoryCaseStore implements CaseStore {
  private static readonly headShaField = /("head_sha"\s*:\s*")[^"]*(")/g;

  private readonly props: z.output<typeof DirectoryCaseStorePropsSchema>;

  constructor(props: DirectoryCaseStoreProps) {
    this.props = DirectoryCaseStorePropsSchema.parse(props);
  }

  ids(): string[] {
    return readdirSync(this.props.directory, { withFileTypes: true })
      .filter((entry) => entry.isDirectory() && existsSync(this.manifestPath(entry.name)))
      .map((entry) => entry.name)
      .sort();
  }

  load(caseId: string): PlantedCase {
    const manifestPath = this.manifestPath(caseId);
    if (!existsSync(manifestPath)) throw new UnknownCaseError({ caseId, directory: this.props.directory });

    const parsed = PlantedCaseJsonSchema.safeParse(readFileSync(manifestPath, "utf8"));
    if (!parsed.success) throw new CaseManifestInvalidError({ caseId, detail: z.prettifyError(parsed.error) });
    if (parsed.data.eval.id !== caseId) throw new CaseIdMismatchError({ directoryName: caseId, caseId: parsed.data.eval.id });

    return parsed.data;
  }

  patchPath(caseId: string): string {
    return join(this.props.directory, caseId, this.load(caseId).plant.patch);
  }

  recordHeadSha(caseId: string, headSha: string): void {
    const manifestPath = this.manifestPath(caseId);
    const text = readFileSync(manifestPath, "utf8");
    if ((text.match(DirectoryCaseStore.headShaField) ?? []).length !== 1) throw new HeadShaFieldMissingError({ caseId });

    writeFileSync(manifestPath, text.replace(DirectoryCaseStore.headShaField, `$1${headSha}$2`));
  }

  private manifestPath(caseId: string): string {
    return join(this.props.directory, caseId, "case.json");
  }
}
