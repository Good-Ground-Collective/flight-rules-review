import { z } from "zod";

/** Claude Code reports `resetsAt` in Unix seconds; a millisecond value is accepted too. */
export const EpochSchema = z
  .number()
  .positive()
  .transform((value) => new Date(value > 1e12 ? value : value * 1000));

export const RateLimitEventWireSchema = z
  .object({
    type: z.literal("rate_limit_event"),
    rate_limit_info: z.object({
      status: z.string(),
      resetsAt: EpochSchema.optional(),
      rateLimitType: z.string().optional(),
    }),
  })
  .transform((event) => ({
    status: event.rate_limit_info.status,
    resetsAt: event.rate_limit_info.resetsAt,
    limitType: event.rate_limit_info.rateLimitType,
  }));

export const AssistantErrorWireSchema = z
  .object({ type: z.literal("assistant"), error: z.string() })
  .transform((message) => ({ error: message.error }));

export const ResultMessageWireSchema = z
  .object({
    type: z.literal("result"),
    subtype: z.string().optional(),
    is_error: z.boolean().optional(),
    result: z.string().optional(),
  })
  .transform((message) => ({
    subtype: message.subtype,
    isError: message.is_error ?? false,
    text: message.result,
  }));
