import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { gatherStates } from "#src/action-steps/__tests__/fixtures/gather-state-builder.js";
import { InvalidGatherStateError } from "#src/action-steps/services/gather-state/gather-state-errors.js";
import { JsonGatherStateFile } from "#src/action-steps/services/gather-state/gather-state-file.js";
import { reviewFixtures } from "#src/review/__tests__/fixtures/review-fixtures.js";

describe("JsonGatherStateFile", () => {
  const directory = (): string => mkdtempSync(join(tmpdir(), "gather-state-"));

  it("round-trips the state, including recovered records", () => {
    const file = new JsonGatherStateFile({ directory: directory() });
    const state = gatherStates.state({
      recovered: {
        summaryCommentId: 77,
        state: undefined,
        records: [{ record: reviewFixtures.record(), location: { kind: "review_comment", comment_id: 301 }, url: "https://github.com/o/r/pull/7#discussion_r301" }],
        informational: [],
        unrecovered: [],
        stateUnreadable: false,
        problems: ["p"],
        notes: ["n"],
      },
    });

    file.write(state);

    expect(file.read()).toEqual(state);
  });

  it("writes camelCase keys as two-space JSON", () => {
    const dir = directory();
    new JsonGatherStateFile({ directory: dir }).write(gatherStates.state());

    const text = readFileSync(join(dir, "gather-state.json"), "utf8");

    expect(text).toMatch(/^\{\n  "prNumber": 7,\n  "headSha": /);
    expect(text).not.toContain("pr_number");
  });

  it("rejects a state whose shape is wrong instead of casting it", () => {
    const dir = directory();
    const { prNumber: _omitted, ...incomplete } = gatherStates.state();
    writeFileSync(join(dir, "gather-state.json"), JSON.stringify({ ...incomplete, run: "yes" }));

    const read = () => new JsonGatherStateFile({ directory: dir }).read();

    expect(read).toThrow(InvalidGatherStateError);
    expect(read).toThrow(/gather-state\.json is invalid: .*prNumber/s);
  });
});

describe("InvalidGatherStateError", () => {
  it("names the file and what is wrong with it", () => {
    const error = new InvalidGatherStateError({ file: "/out/gather-state.json", detail: "bad" });

    expect(error.name).toBe("InvalidGatherStateError");
    expect(error.file).toBe("/out/gather-state.json");
    expect(error.message).toBe("gather state /out/gather-state.json is invalid: bad");
  });
});
