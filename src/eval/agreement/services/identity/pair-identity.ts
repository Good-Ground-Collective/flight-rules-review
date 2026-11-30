import { createHash } from "node:crypto";
import type { JudgementRecord } from "#src/eval/agreement/schemas/judgement-record/judgement-record-schema.js";

/** Names a pair of a planted issue and a review finding, so the same pair is one pair however many repeats judged it. */
export interface PairIdentity {
  /** `p-` and twelve hex digits of the sha256 of the dataset, case, issue and the finding's path, line and subject. */
  idOf(record: JudgementRecord): string;
}

export class Sha256PairIdentity implements PairIdentity {
  idOf(record: JudgementRecord): string {
    const key = JSON.stringify([record.dataset, record.caseId, record.issueId, record.findingPath, record.findingLine, record.findingSubject]);
    return `p-${createHash("sha256").update(key).digest("hex").slice(0, 12)}`;
  }
}

export const pairIdentity: PairIdentity = new Sha256PairIdentity();
