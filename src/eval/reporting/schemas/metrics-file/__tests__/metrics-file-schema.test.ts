import { describe, expect, it } from "vitest";
import { evalReportFixtures as fixtures } from "#src/eval/reporting/__tests__/fixtures/eval-report-fixtures.js";
import { MetricsWireSchema } from "#src/eval/reporting/schemas/metrics-file/metrics-file-schema.js";

describe("MetricsWireSchema", () => {
  it("writes the report's snake_case keys and the shard counts", () => {
    const report = fixtures.report([fixtures.scoredRun({ caseId: "a", run: 0, recall: 1 })], { stopReason: "missing-shards" });

    const written = MetricsWireSchema.parse({ report, receivedShards: 1, missingShards: 2 });

    expect(Object.keys(written).sort()).toEqual(["aggregate", "cases", "invalid_runs", "meta", "noise_floor", "shards"]);
    expect(written.shards).toEqual({ received: 1, missing: 2 });
    expect(written.meta).toMatchObject({ truncated: true, stop_reason: "missing-shards" });
  });
});
