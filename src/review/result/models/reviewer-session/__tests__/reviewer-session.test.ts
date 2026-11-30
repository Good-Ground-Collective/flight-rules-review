import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { describe, expect, it } from "vitest";
import { REVIEWER_ALLOWED_TOOLS, REVIEWER_DISALLOWED_TOOLS } from "#src/review/result/models/reviewer-session/reviewer-session.js";
import { RepositoryDist } from "#src/review/result/services/strict-mode/__tests__/fixtures/repository-dist.js";

describe("reviewer session tool lists", () => {
  const action = readFileSync(join(dirname(new RepositoryDist().path), "action.yml"), "utf8");

  const argument = (flag: string): string[] => {
    const match = new RegExp(`${flag} "([^"]*)"`).exec(action);
    return match?.[1]?.split(",") ?? [];
  };

  it("matches the tools action.yml allows", () => {
    expect(argument("--allowed-tools")).toEqual([...REVIEWER_ALLOWED_TOOLS]);
  });

  it("matches the tools action.yml disallows", () => {
    expect(argument("--disallowed-tools")).toEqual([...REVIEWER_DISALLOWED_TOOLS]);
  });
});
