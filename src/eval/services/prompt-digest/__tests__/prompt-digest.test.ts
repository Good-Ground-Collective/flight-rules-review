import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { promptDigest } from "#src/eval/services/prompt-digest/prompt-digest.js";

describe("Sha256PromptDigest", () => {
  const root = mkdtempSync(join(tmpdir(), "prompt-digest-"));

  afterAll(() => {
    rmSync(root, { recursive: true, force: true });
  });

  it("hashes the file's bytes", () => {
    const file = join(root, "prompt.md");
    writeFileSync(file, "abc");

    expect(promptDigest.sha256(file)).toBe("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
  });

  it("changes when the prompt changes", () => {
    const file = join(root, "changing.md");
    writeFileSync(file, "one");
    const before = promptDigest.sha256(file);
    writeFileSync(file, "two");

    expect(promptDigest.sha256(file)).not.toBe(before);
  });
});
