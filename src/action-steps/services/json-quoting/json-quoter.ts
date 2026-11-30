/** Serialises JSON for the action's `schema` output, which the workflow passes inside a single-quoted shell argument. */
export interface JsonQuoter {
  /** Apostrophes become `\u0027` JSON escapes so the text cannot end the quoted argument early. */
  quote(value: unknown): string;
}

export class ShellJsonQuoter implements JsonQuoter {
  quote(value: unknown): string {
    return JSON.stringify(value).replaceAll("'", "\\u0027");
  }
}

export const jsonQuoter: JsonQuoter = new ShellJsonQuoter();
