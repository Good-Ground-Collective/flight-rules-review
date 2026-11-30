import { z } from "zod";

/** One line of a JSON Lines file, parsed; a line that is not JSON fails the schema instead of throwing. */
export const JsonLineSchema = z.string().transform((text, context): unknown => {
  try {
    return JSON.parse(text);
  } catch {
    context.issues.push({ code: "custom", message: "the line is not JSON", input: text });
    return z.NEVER;
  }
});
