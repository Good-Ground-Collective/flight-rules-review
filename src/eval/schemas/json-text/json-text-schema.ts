import { z } from "zod";

/** The text of a JSON file, parsed; text that is not JSON fails the schema instead of throwing. Pipe it into the schema of what the file holds. */
export const JsonTextSchema = z.string().transform((text, context): unknown => {
  try {
    return JSON.parse(text) as unknown;
  } catch {
    context.issues.push({ code: "custom", message: "the text is not valid JSON", input: text });
    return z.NEVER;
  }
});
