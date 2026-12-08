import { z } from "zod";

/**
 * The text of a JSON file, parsed; text that is not JSON fails the schema instead of throwing, naming the kind of file
 * (for example "baseline file"). Pipe it into the schema of what the file holds.
 */
export const jsonTextSchema = (kind: string) =>
  z.string().transform((text, context): unknown => {
    try {
      return JSON.parse(text) as unknown;
    } catch {
      context.issues.push({ code: "custom", message: `the ${kind} is not valid JSON`, input: text });
      return z.NEVER;
    }
  });
