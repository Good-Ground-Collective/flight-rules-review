import { z } from "zod";

/** Claude Code reports `resetsAt` in Unix seconds; a millisecond value is accepted too. A value that is not a real date is dropped. */
export const EpochSchema = z
  .number()
  .positive()
  .transform((value) => new Date(value > 1e12 ? value : value * 1000))
  .refine((date) => !Number.isNaN(date.getTime()), "not a valid timestamp");

export const RateLimitEventWireSchema = z
  .object({
    type: z.literal("rate_limit_event"),
    rate_limit_info: z.object({
      status: z.string(),
      resetsAt: EpochSchema.optional().catch(undefined),
      rateLimitType: z.string().optional().catch(undefined),
    }),
  })
  .transform((event) => ({
    status: event.rate_limit_info.status,
    resetsAt: event.rate_limit_info.resetsAt,
    limitType: event.rate_limit_info.rateLimitType,
  }));

export const AssistantMessageWireSchema = z
  .object({ type: z.literal("assistant"), error: z.string().optional() })
  .transform((message) => ({ error: message.error }));

export const ResultMessageWireSchema = z
  .object({
    type: z.literal("result"),
    subtype: z.string().optional(),
    is_error: z.boolean().optional(),
    result: z.string().optional(),
    errors: z.array(z.string()).optional().catch(undefined),
    structured_output: z.unknown().optional(),
    total_cost_usd: z.number().nonnegative().optional().catch(undefined),
    duration_ms: z.number().nonnegative().optional().catch(undefined),
    num_turns: z.number().int().nonnegative().optional().catch(undefined),
  })
  .transform((message) => ({
    subtype: message.subtype,
    isError: message.is_error ?? false,
    text: message.result,
    errors: message.errors ?? [],
    structuredOutput: message.structured_output,
    totalCostUsd: message.total_cost_usd,
    durationMs: message.duration_ms,
    numTurns: message.num_turns,
  }));
export type ResultMessage = z.output<typeof ResultMessageWireSchema>;
