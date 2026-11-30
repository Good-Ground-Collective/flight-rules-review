import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

/** Fingerprints a prompt file, so results recorded under different prompts are never compared. */
export interface PromptDigest {
  /** The lowercase hex sha256 of the file's bytes. */
  sha256(file: string): string;
}

export class Sha256PromptDigest implements PromptDigest {
  sha256(file: string): string {
    return createHash("sha256").update(readFileSync(file)).digest("hex");
  }
}

export const promptDigest: PromptDigest = new Sha256PromptDigest();
