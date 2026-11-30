import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  CaseIdMismatchError,
  CaseManifestInvalidError,
  HeadShaFieldMissingError,
  UnknownCaseError,
} from "#src/eval/services/case-store/case-store-errors.js";
import { DirectoryCaseStore } from "#src/eval/services/case-store/case-store.js";

describe("DirectoryCaseStore", () => {
  let directory: string;
  let store: DirectoryCaseStore;

  const manifest = (overrides: Record<string, unknown> = {}): string =>
    JSON.stringify(
      {
        eval: {
          id: "alpha",
          repo: "acme/widgets",
          base_sha: "a".repeat(40),
          head_sha: "b".repeat(40),
          dataset: "planted-bugs-v1",
          exhaustive: false,
          issues: [{ id: "i1", path: "src/a.ts", line: 3, description: "d" }],
        },
        source: { commit_sha: "c".repeat(40), pull_number: 12, license: "MIT" },
        plant: { patch: "plant.patch", classes: ["missing-test"] },
        pull: { title: "t", body: "b" },
        ...overrides,
      },
      null,
      2,
    );

  const writeCase = (name: string, text: string): void => {
    mkdirSync(join(directory, name), { recursive: true });
    writeFileSync(join(directory, name, "case.json"), text);
  };

  beforeEach(() => {
    directory = mkdtempSync(join(tmpdir(), "case-store-"));
    store = new DirectoryCaseStore({ directory });
  });

  afterEach(() => {
    rmSync(directory, { recursive: true, force: true });
  });

  it("lists case directories that have a manifest, sorted", () => {
    writeCase("beta", manifest());
    writeCase("alpha", manifest());
    mkdirSync(join(directory, "empty"));

    expect(store.ids()).toEqual(["alpha", "beta"]);
  });

  it("loads a case and maps its source to camelCase", () => {
    writeCase("alpha", manifest());

    const loaded = store.load("alpha");

    expect(loaded.eval.head_sha).toBe("b".repeat(40));
    expect(loaded.source).toEqual({ commitSha: "c".repeat(40), pullNumber: 12, license: "MIT" });
    expect(store.patchPath("alpha")).toBe(join(directory, "alpha", "plant.patch"));
  });

  it("raises UnknownCaseError for a missing case", () => {
    expect(() => store.load("nope")).toThrow(UnknownCaseError);
  });

  it("raises CaseManifestInvalidError for text that is not JSON", () => {
    writeCase("alpha", "{not json");

    expect(() => store.load("alpha")).toThrow(CaseManifestInvalidError);
  });

  it("raises CaseManifestInvalidError for an unknown field", () => {
    writeCase("alpha", manifest({ extra: true }));

    expect(() => store.load("alpha")).toThrow(CaseManifestInvalidError);
  });

  it("raises CaseManifestInvalidError for a patch name that leaves the case directory", () => {
    writeCase("alpha", manifest({ plant: { patch: "../x.patch", classes: ["missing-test"] } }));

    expect(() => store.load("alpha")).toThrow(CaseManifestInvalidError);
  });

  it("raises CaseManifestInvalidError for a patch name that is the case directory itself", () => {
    writeCase("alpha", manifest({ plant: { patch: ".", classes: ["missing-test"] } }));

    expect(() => store.load("alpha")).toThrow(CaseManifestInvalidError);
  });

  it("raises CaseIdMismatchError when the directory and the manifest disagree", () => {
    writeCase("beta", manifest());

    expect(() => store.load("beta")).toThrow(CaseIdMismatchError);
  });

  it("replaces only the head_sha value when recording", () => {
    writeCase("alpha", manifest());

    store.recordHeadSha("alpha", "d".repeat(40));

    expect(readFileSync(join(directory, "alpha", "case.json"), "utf8")).toBe(manifest().replace("b".repeat(40), "d".repeat(40)));
  });

  it("raises HeadShaFieldMissingError when there is no head_sha to replace", () => {
    writeCase("alpha", "{}");

    expect(() => store.recordHeadSha("alpha", "d".repeat(40))).toThrow(HeadShaFieldMissingError);
  });
});
