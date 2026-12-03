import { z } from "zod";

/** An optional input where a blank value, which is what an unset workflow input arrives as, means the same as none. */
export const BlankAsUnsetSchema = z
  .string()
  .optional()
  .transform((value): unknown => (value === undefined || value.trim() === "" ? undefined : value));
