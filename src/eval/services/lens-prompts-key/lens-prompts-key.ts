import type { LensPromptDigests } from "#src/eval/models/eval-report/eval-report.js";

/** Turns the lens prompt hashes a run or baseline recorded into one comparable, readable key. */
export interface LensPromptsKey {
  /** Two records used the same lens prompts exactly when their keys are equal, whatever the order of their lenses. "not used" when they recorded no hashes. */
  key(digests: LensPromptDigests): string;
}

export class SortedLensPromptsKey implements LensPromptsKey {
  key(digests: LensPromptDigests): string {
    const { lensTemplateSha256, lensPromptSha256 } = digests;
    if (lensTemplateSha256 === undefined && lensPromptSha256 === undefined) return "not used";

    const lenses = Object.entries(lensPromptSha256 ?? {})
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([lens, sha256]) => `${lens} (sha256 ${sha256})`);
    return [`template (sha256 ${lensTemplateSha256 ?? "none"})`, ...lenses].join(", ");
  }
}

export const lensPromptsKey: LensPromptsKey = new SortedLensPromptsKey();
