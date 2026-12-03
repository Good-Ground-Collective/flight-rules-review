import { readFileSync } from "node:fs";
import { join } from "node:path";
import { FlightRulesExtensions } from "@good-ground-collective/flight-rules/review";
import type { FileCoverageInput, ReviewerSchemaInput, StrictCheckInput } from "#src/review/result/models/strict-check-input/strict-check-input.js";

/** Holds a review pass to strict mode: checks its problems and builds the schema the reviewer is given. */
export interface StrictMode {
  /** Problems that make a pass INCOMPLETE under strict mode. */
  problems(input: StrictCheckInput): string[];
  /** Problems with the files the review accounts for: a changed file it omits and a file it lists twice. */
  fileCoverageProblems(input: FileCoverageInput): string[];
  /**
   * The model-facing schema: flight-rules' transport schema with `extensions.flight_rules` required, and its `coverage`
   * required too when `requireFileCoverage` is set.
   * Kept draft-07 because Claude Code validates structured output with Ajv.
   */
  reviewerSchema(input: ReviewerSchemaInput): Record<string, unknown>;
}

/**
 * Strict mode: every pass is comprehensive, and a pass only counts when it accounts for every Tier A
 * mandate of every applicable charter. This action runs no PR-head linter, so `enforced` is never a
 * valid coverage state; mandates are `reviewed` by hand or `waived` by trusted repo configuration.
 * File coverage (`coverage.files`) is accepted but only enforced when the caller asks for it.
 */
export class FlightRulesStrictMode implements StrictMode {
  private readonly extensions = new FlightRulesExtensions({
    lintStatuses: ["absent"],
    mandateStates: ["reviewed", "waived", "not_applicable"],
  });

  problems(input: StrictCheckInput): string[] {
    return this.extensions.problems(input);
  }

  fileCoverageProblems(input: FileCoverageInput): string[] {
    return this.extensions.fileCoverageProblems(input);
  }

  reviewerSchema(input: ReviewerSchemaInput): Record<string, unknown> {
    const { kitHome, requireFileCoverage } = input;
    const transport: unknown = JSON.parse(
      readFileSync(join(kitHome, "flight-rules", "contracts", "code-review", "review.v1.transport.schema.json"), "utf8"),
    );
    const schema = this.extensions.withExtension(transport);
    if (requireFileCoverage) this.requireCoverage(schema);
    return schema;
  }

  /** The package's splice has no option to require `coverage`, so it is added to `extensions.flight_rules.required` here. */
  private requireCoverage(schema: Record<string, unknown>): void {
    const flightRules = (schema as { properties: { extensions: { properties: { flight_rules: { required?: string[] } } } } }).properties.extensions.properties
      .flight_rules;
    flightRules.required = [...(flightRules.required ?? []), "coverage"];
  }
}

export const strictMode: StrictMode = new FlightRulesStrictMode();
