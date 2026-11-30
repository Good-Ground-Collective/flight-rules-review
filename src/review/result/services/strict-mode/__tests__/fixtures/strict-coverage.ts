export class StrictCoverage {
  readonly coverage = {
    charterCoverage: {
      charters: ["coding-charter"],
      mandates: [
        { id: "M-1", charter: "coding-charter", state: "reviewed", files: ["src/a.ts"] },
        { id: "M-2", charter: "coding-charter", state: "not_applicable", files: [] },
      ],
    },
    lint: { status: "absent", detail: "No linter runs in strict mode." },
    counts: { tierA: 0, tierB: 0, holistic: 1 },
  };
}
