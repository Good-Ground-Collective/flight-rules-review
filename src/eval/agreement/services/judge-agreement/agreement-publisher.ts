import { mkdirSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import type { RatedPair } from "#src/eval/agreement/models/rated-pair/rated-pair.js";
import type { Disagreement } from "#src/eval/agreement/schemas/disagreement/disagreement-schema.js";
import { agreementReport } from "#src/eval/agreement/services/agreement-report/agreement-report.js";
import { judgeAgreement } from "#src/eval/agreement/services/judge-agreement/judge-agreement.js";

/** What an eval mode hands over once it has the judge's and the human's answers for every pair. */
export interface AgreementPublication {
  judgeModel: string;
  judgePromptSha256: string;
  ratings: readonly RatedPair[];
  disagreements: readonly Disagreement[];
  threshold: number;
  resultPath: string;
  /** Parses the agreement figures, with `extraFields`, into the lines of the result file. */
  resultSchema: { parse(input: unknown): unknown };
  /** Result fields only this mode has, such as the self-flip rate. */
  extraFields?: Readonly<Record<string, unknown>>;
  /** Further lines printed before the result path. */
  notes?: readonly string[];
}

/** Measures the agreement, writes the result file and prints the report, the same way for every mode that compares a judge with the human labels. */
export interface AgreementPublisher {
  /** Returns the exit code: 0 when raw agreement reaches the threshold, 1 when it does not. Throws `NoRatedPairsError` for no ratings. */
  publish(publication: AgreementPublication): number;
}

export class FileAgreementPublisher implements AgreementPublisher {
  publish(publication: AgreementPublication): number {
    const { judgeModel, judgePromptSha256, threshold, disagreements, resultPath } = publication;
    const measure = judgeAgreement.measure(publication.ratings);
    const { pairs, agreed, rawAgreement, kappa, confusion } = measure;

    const result = publication.resultSchema.parse({ judgeModel, judgePromptSha256, pairs, agreed, rawAgreement, kappa, threshold, passed: rawAgreement >= threshold, confusion, disagreements, ...publication.extraFields });
    mkdirSync(dirname(resultPath), { recursive: true });
    writeFileSync(resultPath, `${JSON.stringify(result, null, 2)}\n`);

    process.stdout.write(agreementReport.render({ judgeModel, judgePromptSha256, measure, threshold, disagreements, notes: publication.notes, resultPath }));
    return rawAgreement >= threshold ? 0 : 1;
  }
}

export const agreementPublisher: AgreementPublisher = new FileAgreementPublisher();
