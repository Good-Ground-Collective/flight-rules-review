import { z } from "zod";

/** The arguments of an `eval:build` run once parsed: either every case or the named ones, never both. */
export const CaseBuildRequestSchema = z
  .object({ all: z.boolean().default(false), record: z.boolean().default(false), caseIds: z.array(z.string().min(1)) })
  .refine((request) => request.all !== request.caseIds.length > 0, { message: "name at least one case id or pass --all, not both" });
