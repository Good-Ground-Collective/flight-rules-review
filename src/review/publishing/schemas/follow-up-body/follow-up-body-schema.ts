import { OptionalNitpickBundleSchema } from "@good-ground-collective/flight-rules/review";
import { z } from "zod";

/** Reads the bundle out of a follow-up comment body: the first fenced `json` block, parsed as a follow-up bundle. */
export const FollowUpBodySchema = z
  .string()
  .transform((body, ctx) => {
    const fenced = /^(`{3,})json\n([\s\S]*?)\n\1[ \t]*$/m.exec(body);
    if (fenced === null) {
      ctx.issues.push({ code: "custom", message: "it has no fenced json block", input: body });
      return z.NEVER;
    }
    try {
      return JSON.parse(fenced[2]!) as unknown;
    } catch (error) {
      ctx.issues.push({ code: "custom", message: `its json block is not valid json (${(error as Error).message})`, input: body });
      return z.NEVER;
    }
  })
  .pipe(OptionalNitpickBundleSchema);
