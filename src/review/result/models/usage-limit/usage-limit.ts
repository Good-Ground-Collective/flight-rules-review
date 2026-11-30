import { z } from "zod";

export const UsageLimitSchema = z.object({
  resetsAt: z.date().optional().describe("When the limit resets, when Claude Code reported a timestamp."),
  resetText: z
    .string()
    .optional()
    .describe("The reset time as Claude Code worded it, used when no timestamp was reported (for example `3pm (UTC)`)."),
  limitType: z
    .string()
    .optional()
    .describe("Which subscription limit was hit, as Claude Code names it (`five_hour`, `seven_day`, `seven_day_opus`, ...)."),
});

/** A reviewer session that stopped because the Claude subscription behind the OAuth token ran out of usage. */
export type UsageLimit = z.output<typeof UsageLimitSchema>;
