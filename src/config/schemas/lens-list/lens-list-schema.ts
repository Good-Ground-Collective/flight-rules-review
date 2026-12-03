import { z } from "zod";
import { BlankAsUnsetSchema } from "#src/config/schemas/blank-as-unset/blank-as-unset-schema.js";
import { ReviewLensSchema } from "#src/review/result/schemas/review-lens/review-lens-schema.js";

/**
 * The comma list the `ensemble-lenses` input takes, in slot order; blank or unset means no lens passes. A lens named twice is
 * refused: two passes with one lens would cost twice and the merge only combines findings across different lenses.
 */
export const LensListSchema = BlankAsUnsetSchema.pipe(z.string().optional())
  .transform((value) =>
    (value ?? "")
      .split(",")
      .map((name) => name.trim())
      .filter((name) => name !== ""),
  )
  .pipe(z.array(ReviewLensSchema).refine((lenses) => new Set(lenses).size === lenses.length, { message: "a lens may be listed only once" }));
