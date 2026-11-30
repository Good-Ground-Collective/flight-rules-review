import type { AgreementMeasure } from "#src/eval/agreement/models/agreement-measure/agreement-measure.js";
import type { Disagreement } from "#src/eval/agreement/schemas/agreement-result/agreement-result-schema.js";

/** What a person reads after the judge's verdicts were compared with the human labels. */
export interface AgreementReportDetails {
  judgeModel: string;
  judgePromptSha256: string;
  measure: AgreementMeasure;
  threshold: number;
  disagreements: readonly Disagreement[];
  /** Further lines printed before the result path, such as how often the judge flipped its own verdict. */
  notes?: readonly string[];
  resultPath: string;
}

/** Renders a judge-agreement result as text. */
export interface AgreementReport {
  /** The judge, raw agreement against the threshold, kappa, the confusion matrix, each disagreement, then the notes and the result path. */
  render(details: AgreementReportDetails): string;
}

export class TextAgreementReport implements AgreementReport {
  render(details: AgreementReportDetails): string {
    const { measure, threshold } = details;
    const { confusion } = measure;
    const kappa = measure.kappa === undefined ? "undefined (chance explains complete agreement)" : measure.kappa.toFixed(3);
    const verdict = measure.rawAgreement >= threshold ? "PASS" : "FAIL";

    return [
      `Judge ${details.judgeModel} (prompt sha256 ${details.judgePromptSha256})`,
      `Raw agreement ${measure.agreed}/${measure.pairs} = ${measure.rawAgreement.toFixed(3)} (threshold ${threshold.toFixed(2)}): ${verdict}`,
      `Cohen's kappa ${kappa}`,
      "Confusion matrix (rows: human, columns: judge)",
      "              judge same  judge different",
      `human same    ${String(confusion.sameSame).padStart(10)}  ${String(confusion.sameDifferent).padStart(15)}`,
      `human diff    ${String(confusion.differentSame).padStart(10)}  ${String(confusion.differentDifferent).padStart(15)}`,
      this.disagreements(details.disagreements),
      ...(details.notes ?? []),
      `Result: ${details.resultPath}`,
      "",
    ].join("\n");
  }

  private disagreements(disagreements: readonly Disagreement[]): string {
    if (disagreements.length === 0) return "No disagreements.";

    const lines = disagreements.map((entry) => {
      const note = entry.humanNote === "" ? "" : ` (${entry.humanNote})`;
      return `  ${entry.pairId} case ${entry.caseId}: human ${entry.humanSame ? "same" : "different"}, judge ${entry.judgeSame ? "same" : "different"}${note}`;
    });
    return `Disagreements:\n${lines.join("\n")}`;
  }
}

export const agreementReport: AgreementReport = new TextAgreementReport();
