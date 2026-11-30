import { readFileSync } from "node:fs";
import { join } from "node:path";
import { FlightRulesExtensions } from "@good-ground-collective/flight-rules/review";
import type { StrictCheckInput } from "#src/review/result/models/strict-check-input/strict-check-input.js";

/** Holds a review pass to strict mode and builds the schema and argument text the reviewer is given. */
export interface StrictMode {
  /** Problems that make a pass INCOMPLETE under strict mode. */
  problems(input: StrictCheckInput): string[];
  /**
   * The model-facing schema: flight-rules' transport schema with `extensions.flight_rules` required.
   * Kept draft-07 because Claude Code validates structured output with Ajv.
   */
  reviewerSchema(kitHome: string): Record<string, unknown>;
  /** JSON text safe inside a single-quoted shell-style argument: apostrophes become JSON escapes. */
  quotableJson(value: unknown): string;
}

/**
 * Strict mode: every pass is comprehensive, and a pass only counts when it accounts for every Tier A
 * mandate of every applicable charter. This action runs no PR-head linter, so `enforced` is never a
 * valid coverage state; mandates are `reviewed` by hand or `waived` by trusted repo configuration.
 * File coverage (`coverage.files`) is accepted but not enforced.
 */
export class FlightRulesStrictMode implements StrictMode {
  private readonly extensions = new FlightRulesExtensions({
    lintStatuses: ["absent"],
    mandateStates: ["reviewed", "waived", "not_applicable"],
  });

  problems(input: StrictCheckInput): string[] {
    return this.extensions.problems(input);
  }

  reviewerSchema(kitHome: string): Record<string, unknown> {
    const transport: unknown = JSON.parse(
      readFileSync(join(kitHome, "flight-rules", "contracts", "code-review", "review.v1.transport.schema.json"), "utf8"),
    );
    return this.extensions.withExtension(transport);
  }

  quotableJson(value: unknown): string {
    return JSON.stringify(value).replaceAll("'", "\\u0027");
  }
}

export const strictMode: StrictMode = new FlightRulesStrictMode();
