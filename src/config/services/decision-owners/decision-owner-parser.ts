import { z } from "zod";

const INPUT_NAME = "decision-owners";

const OwnerMapSchema = z.record(z.string().min(1), z.array(z.string().min(1)).min(1));

const JsonOwnerMapSchema = z
  .string()
  .startsWith("{")
  .transform((text, ctx) => {
    try {
      return JSON.parse(text) as unknown;
    } catch (error) {
      ctx.addIssue({
        code: "custom",
        message: `The ${INPUT_NAME} input is not valid JSON: ${error instanceof Error ? error.message : String(error)}`,
      });
      return z.NEVER;
    }
  })
  .pipe(OwnerMapSchema);

const LoginListSchema = z
  .string()
  .refine((text) => !text.startsWith("{"))
  .transform((text) =>
    text
      .split(/[\s,]+/)
      .map((login) => login.replace(/^@/, "").trim())
      .filter((login) => login !== ""),
  )
  .transform((logins): Record<string, string[]> => (logins.length === 0 ? {} : { "*": logins }));

const DecisionOwnersInputSchema = z.object({
  [INPUT_NAME]: z.string().trim().pipe(z.union([JsonOwnerMapSchema, LoginListSchema])),
});

/** Turns the raw decision-owners input into a map from decision role to GitHub logins. */
export interface DecisionOwnerParser {
  /** Parses `role: [login]` maps (JSON) or a plain login list, which maps every decision owner. */
  parse(raw: string): Record<string, string[]>;
}

/** The decision-owner parser for the action's text input. */
export class TextDecisionOwnerParser implements DecisionOwnerParser {
  parse(raw: string): Record<string, string[]> {
    return DecisionOwnersInputSchema.parse({ [INPUT_NAME]: raw })[INPUT_NAME];
  }
}

export const decisionOwnerParser: DecisionOwnerParser = new TextDecisionOwnerParser();
