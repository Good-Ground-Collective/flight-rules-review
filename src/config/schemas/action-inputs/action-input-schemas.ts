import { SeveritySchema } from "@good-ground-collective/flight-rules/review";
import { z } from "zod";

export const FailOnSchema = z.enum(["not-approved", "incomplete", "never"]);
export type FailOn = z.infer<typeof FailOnSchema>;

export const BooleanFlagSchema = z
  .string()
  .default("false")
  .transform((value) => value.trim().toLowerCase() === "true");

const BaseSchema = z.object({
  GITHUB_REPOSITORY: z.string().regex(/^[^/]+\/[^/]+$/),
  GH_TOKEN: z.string().min(1),
  GITHUB_API_URL: z.string().url().default("https://api.github.com"),
  GITHUB_GRAPHQL_URL: z.string().url().default("https://api.github.com/graphql"),
  PR_NUMBER: z.coerce.number().int().positive(),
  APP_SLUG: z.string().min(1),
  KIT_HOME: z.string().min(1),
  OUT_DIR: z.string().min(1),
});

export const GatherInputSchema = BaseSchema.extend({
  WORKSPACE: z.string().min(1),
  CONTEXT_PATH: z.string().min(1).default("CODE-REVIEW.md"),
  DECISION_OWNERS: z.string().default(""),
  REQUIRE_DECISION_MAPPING: BooleanFlagSchema,
  REQUIRE_FILE_COVERAGE: BooleanFlagSchema,
  SKIP_LABEL: z.string().default(""),
  EVENT_NAME: z.string().default(""),
  EXPECTED_HEAD_SHA: z.string().default(""),
  SENDER_LOGIN: z.string().default(""),
  MAX_CHANGED_LINES: z.coerce.number().int().positive().default(20000),
  GITHUB_RUN_ID: z.string().default(""),
  GITHUB_OUTPUT: z.string().min(1),
});
export type GatherInput = z.infer<typeof GatherInputSchema>;

export const PostInputSchema = BaseSchema.extend({
  REQUEST_CHANGES: BooleanFlagSchema,
  APPROVE: BooleanFlagSchema,
  FAIL_ON: FailOnSchema.default("not-approved"),
  LATE_FINDING_THRESHOLD: SeveritySchema.default("critical"),
  EXECUTION_FILE: z.string().default(""),
  CLAUDE_OUTCOME: z.string().default(""),
  DRY_RUN: BooleanFlagSchema,
  GITHUB_STEP_SUMMARY: z.string().default(""),
  GITHUB_SERVER_URL: z.string().url().default("https://github.com"),
  GITHUB_RUN_ID: z.string().default(""),
  GITHUB_OUTPUT: z.string().default(""),
  MODEL: z.string().default(""),
});
export type PostInput = z.infer<typeof PostInputSchema>;
