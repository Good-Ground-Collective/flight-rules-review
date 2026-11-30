import type { JudgementRecord } from "#src/eval/agreement/schemas/judgement-record/judgement-record-schema.js";
import type { LabelPair } from "#src/eval/agreement/schemas/label-pair/label-pair-schema.js";

/** Builders for the records and pairs the agreement tests use. */
export class AgreementFixtures {
  record(overrides: Partial<JudgementRecord> = {}): JudgementRecord {
    return {
      dataset: "planted-bugs-v1",
      caseId: "case-a",
      run: 0,
      issueId: "swallowed",
      issuePath: "src/a.ts",
      issueStartLine: undefined,
      issueLine: 10,
      issueDescription: "readAsPerson swallows every error.",
      findingPath: "src/a.ts",
      findingStartLine: undefined,
      findingLine: 10,
      findingSubject: "Validate the input before use",
      findingDiscussion: "Unvalidated input reaches the query.",
      findingDetails: "Parse the input with the schema.",
      same: true,
      reason: "both name the swallowed error",
      judgeModel: "judge-model",
      judgePromptSha256: "a".repeat(64),
      ...overrides,
    };
  }

  /** Per case: `sameEach` pairs judged same, `hardEach` judged different within the window of the issue, `easyEach` judged different in another file. */
  corpus(cases: number, shape: { sameEach?: number; hardEach?: number; easyEach?: number } = {}): JudgementRecord[] {
    const records: JudgementRecord[] = [];
    for (let index = 0; index < cases; index += 1) {
      const base = { caseId: `case-${String(index).padStart(2, "0")}`, issueLine: 100 };
      for (let same = 0; same < (shape.sameEach ?? 2); same += 1) {
        records.push(this.record({ ...base, same: true, findingLine: 100, findingSubject: `same ${same}` }));
      }
      for (let hard = 0; hard < (shape.hardEach ?? 1); hard += 1) {
        records.push(this.record({ ...base, same: false, findingLine: 101 + hard, findingSubject: `hard ${hard}` }));
      }
      for (let easy = 0; easy < (shape.easyEach ?? 1); easy += 1) {
        records.push(this.record({ ...base, same: false, findingPath: `src/other-${easy}.ts`, findingSubject: `easy ${easy}` }));
      }
    }
    return records;
  }

  pair(overrides: Partial<LabelPair> = {}): LabelPair {
    return {
      pairId: "p-000000000001",
      dataset: "planted-bugs-v1",
      caseId: "case-a",
      issue: { id: "swallowed", path: "src/a.ts", startLine: undefined, line: 10, description: "readAsPerson swallows every error." },
      finding: { path: "src/a.ts", startLine: undefined, line: 10, subject: "Validate the input before use", discussion: "Unvalidated input reaches the query.", details: "Parse the input." },
      humanSame: null,
      humanNote: "",
      ...overrides,
    };
  }
}

export const agreementFixtures = new AgreementFixtures();
