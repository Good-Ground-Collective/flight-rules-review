import { z } from "zod";

const DecisionOwnersSchema = z.record(z.string().min(1), z.array(z.string().min(1)).min(1));

/** Turns the raw decision-owners input into a map from decision role to GitHub logins. */
export interface DecisionOwnerParser {
  /** Parses `role: [login]` maps (JSON) or a plain login list, which maps every decision owner. */
  parse(raw: string): Record<string, string[]>;
}

/** The decision-owner parser for the action's text input. */
export class TextDecisionOwnerParser implements DecisionOwnerParser {
  parse(raw: string): Record<string, string[]> {
    const text = raw.trim();
    if (text === "") return {};
    if (text.startsWith("{")) return DecisionOwnersSchema.parse(JSON.parse(text));
    const logins = text
      .split(/[\s,]+/)
      .map((login) => login.replace(/^@/, "").trim())
      .filter((login) => login !== "");
    return logins.length === 0 ? {} : { "*": logins };
  }
}

export const decisionOwnerParser: DecisionOwnerParser = new TextDecisionOwnerParser();
