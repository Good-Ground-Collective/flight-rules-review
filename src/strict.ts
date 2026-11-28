import { readFileSync } from "node:fs";
import { join } from "node:path";
import { FlightRulesExtensions } from "@good-ground-collective/flight-rules/review";

export { FlightRulesExtensionSchema } from "@good-ground-collective/flight-rules/review";
export type { FlightRulesExtension } from "@good-ground-collective/flight-rules/review";

/**
 * Strict mode: every pass is comprehensive, and a pass only counts when it accounts for every Tier A
 * mandate of every applicable charter. This action runs no PR-head linter, so `enforced` is never a
 * valid coverage state; mandates are `reviewed` by hand or `waived` by trusted repo configuration.
 * File coverage (`coverage.files`) is accepted but not enforced.
 */
const extensions = new FlightRulesExtensions({
  lintStatuses: ["absent"],
  mandateStates: ["reviewed", "waived", "not_applicable"],
});

export interface StrictCheckInput {
  review: { review_complete: boolean; incomplete_reason?: string; extensions?: Record<string, unknown> };
  tierA: string[];
  charters: string[];
}

/** Problems that make a pass INCOMPLETE under strict mode. */
export function strictProblems(input: StrictCheckInput): string[] {
  return extensions.problems(input);
}

/**
 * The model-facing schema: flight-rules' transport schema with `extensions.flight_rules` required.
 * Kept draft-07 because Claude Code validates structured output with Ajv.
 */
export function reviewerSchema(kitHome: string): Record<string, unknown> {
  const transport: unknown = JSON.parse(
    readFileSync(join(kitHome, "flight-rules", "contracts", "code-review", "review.v1.transport.schema.json"), "utf8"),
  );
  return extensions.withExtension(transport);
}

/** JSON text safe inside a single-quoted shell-style argument: apostrophes become JSON escapes. */
export function quotableJson(value: unknown): string {
  return JSON.stringify(value).replaceAll("'", "\\u0027");
}
