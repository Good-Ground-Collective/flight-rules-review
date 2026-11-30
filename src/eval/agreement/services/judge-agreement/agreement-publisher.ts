import { mkdirSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import type { z } from "zod";
import type { RatedPair } from "#src/eval/agreement/models/rated-pair/rated-pair.js";
import type { AgreementResultObjectSchema } from "#src/eval/agreement/schemas/agreement-result/agreement-result-schema.js";
import type { Disagreement } from "#src/eval/agreement/schemas/disagreement/disagreement-schema.js";
import { agreementReport } from "#src/eval/agreement/services/agreement-report/agreement-report.js";
import { judgeAgreement } from "#src/eval/agreement/services/judge-agreement/judge-agreement.js";

/** The fields every result file holds and `AgreementPublisher` sets itself, from the judge, the ratings and the threshold. `extraFields` cannot carry them, so no mode can supply or override them. */
type CoreResultFields = z.input<typeof AgreementResultObjectSchema>;

/** The fields of a result file that only one mode has, such as the self-flip rate. */
export type ExtraResultFields<Schema extends z.ZodType<unknown, CoreResultFields>> = Omit<z.input<Schema>, keyof CoreResultFields>;

/** A mode whose result schema has fields beyond the core ones must hand them over as `extraFields`; a mode with none must not. */
type ExtraFieldsOf<Schema extends z.ZodType<unknown, CoreResultFields>> = keyof ExtraResultFields<Schema> extends never
  ? { extraFields?: undefined }
  : { extraFields: Readonly<ExtraResultFields<Schema>> };

/** What an eval mode hands over once it has the judge's and the human's answers for every pair. `resultSchema` parses the agreement figures plus the mode's `extraFields` into the lines of the result file. */
export type AgreementPublication<Schema extends z.ZodType<unknown, CoreResultFields>> = {
  judgeModel: string;
  judgePromptSha256: string;
  ratings: readonly RatedPair[];
  disagreements: readonly Disagreement[];
  threshold: number;
  resultPath: string;
  resultSchema: Schema;
  /** Further lines printed before the result path. */
  notes?: readonly string[];
} & ExtraFieldsOf<Schema>;

/**
 * Measures the agreement, writes the result file and prints the report, the same way for every mode that compares a judge with the human labels.
 */
export interface AgreementPublisher {
  /** Returns the exit code: 0 when raw agreement reaches the threshold, 1 when it does not. Throws `NoRatedPairsError` for no ratings. */
  publish<Schema extends z.ZodType<unknown, CoreResultFields>>(publication: AgreementPublication<Schema>): number;
}

export class FileAgreementPublisher implements AgreementPublisher {
  publish<Schema extends z.ZodType<unknown, CoreResultFields>>(publication: AgreementPublication<Schema>): number {
    const { judgeModel, judgePromptSha256, threshold, disagreements, resultPath } = publication;
    const measure = judgeAgreement.measure(publication.ratings);
    const { pairs, agreed, rawAgreement, kappa, confusion } = measure;

    const result = publication.resultSchema.parse({ ...publication.extraFields, judgeModel, judgePromptSha256, pairs, agreed, rawAgreement, kappa, threshold, passed: rawAgreement >= threshold, confusion, disagreements });
    mkdirSync(dirname(resultPath), { recursive: true });
    writeFileSync(resultPath, `${JSON.stringify(result, null, 2)}\n`);

    process.stdout.write(agreementReport.render({ judgeModel, judgePromptSha256, measure, threshold, disagreements, notes: publication.notes, resultPath }));
    return rawAgreement >= threshold ? 0 : 1;
  }
}

export const agreementPublisher: AgreementPublisher = new FileAgreementPublisher();
