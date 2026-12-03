import { FindingRecordSchema, ReviewStateSchema } from "@good-ground-collective/flight-rules/review";
import { z } from "zod";
import { PlannedPassSchema } from "#src/action-steps/schemas/pass-plan/pass-plan-schema.js";

const RecordEntrySchema = ReviewStateSchema.shape.records.element;
const ActionableEntrySchema = RecordEntrySchema.options[0];
const InformationalEntrySchema = RecordEntrySchema.options[1];

/** What the gather step decided and recovered, handed to the post step through `gather-state.json`. */
export const GatherStateSchema = z.object({
  prNumber: z.number(),
  headSha: z.string(),
  botId: z.number(),
  run: z.boolean(),
  skipReason: z.string(),
  incompleteReason: z.string().describe("Set when the pass must end INCOMPLETE without asking the reviewer."),
  trustedRef: z.string(),
  charters: z.array(z.string()),
  tierA: z.array(z.string()),
  requireFileCoverage: z.boolean().describe("Whether the reviewer was asked for file coverage, so post enforces exactly what gather asked for."),
  passes: z.array(PlannedPassSchema).describe("The review passes gather planned, primary first; empty when no reviewer runs."),
  changedPaths: z.array(z.string()).describe("The files the PR leaves at its head: removed files left out, a renamed file under its new path."),
  policy: z.object({
    owners: z.record(z.string(), z.array(z.string())).describe("Exact `decision_owner` role to logins; `*` applies to every role without its own entry."),
    requireMapping: z.boolean(),
  }),
  recovered: z.object({
    summaryCommentId: z.number().nullable(),
    state: ReviewStateSchema.optional().transform((state) => state),
    records: z.array(z.object({ record: FindingRecordSchema, location: ActionableEntrySchema.shape.location, url: z.string() })),
    informational: z.array(InformationalEntrySchema),
    unrecovered: z.array(ActionableEntrySchema).describe("Indexed records whose marker could not be read; carried forward verbatim so no blocker is dropped."),
    stateUnreadable: z.boolean().describe("True when an earlier summary exists but its state could not be read; it must not be overwritten."),
    problems: z.array(z.string()),
    notes: z.array(z.string()).describe("Reconciled differences from a partial earlier post; worth reporting, not blocking."),
  }),
  summaryUrl: z.string(),
  changesSinceReview: z
    .string()
    .nullable()
    .describe("The `-U0` diff from the last reviewed head to the current head; empty when nothing changed, null when that head cannot be trusted (no recovered state, not a local ancestor, or an INCOMPLETE pass)."),
});
export type GatherState = z.output<typeof GatherStateSchema>;
