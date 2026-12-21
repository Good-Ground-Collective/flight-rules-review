import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { describe, expect, it } from "vitest";
import { RepositoryDist } from "#src/review/__tests__/fixtures/repository-dist.js";
import { REVIEWER_ALLOWED_TOOLS, REVIEWER_DISALLOWED_TOOLS } from "#src/review/result/models/reviewer-session/reviewer-session.js";

describe("reviewer session tool lists", () => {
  const action = readFileSync(join(dirname(new RepositoryDist().path), "action.yml"), "utf8");
  const claudeSteps = action.split(/^ {4}- name: /m).filter((step) => step.includes("uses: anthropics/claude-code-action@"));

  const argument = (step: string, flag: string): string[] => {
    const match = new RegExp(`${flag} "([^"]*)"`).exec(step);
    return match?.[1]?.split(",") ?? [];
  };

  it("runs the primary pass and the three lens slots, in that order", () => {
    expect(claudeSteps.map((step) => /^ {6}id: (\w+)$/m.exec(step)?.[1])).toEqual(["claude", "claude_lens_1", "claude_lens_2", "claude_lens_3"]);
  });

  it("matches the tools action.yml allows, in every Claude step", () => {
    for (const step of claudeSteps) expect(argument(step, "--allowed-tools")).toEqual([...REVIEWER_ALLOWED_TOOLS]);
  });

  it("matches the tools action.yml disallows, in every Claude step", () => {
    for (const step of claudeSteps) expect(argument(step, "--disallowed-tools")).toEqual([...REVIEWER_DISALLOWED_TOOLS]);
  });

  it("passes the allowed-bots input to every Claude step, defaulting to no bots", () => {
    expect(action).toMatch(/^ {2}allowed-bots:\n(?: {4}.*\n)*? {4}default: ''$/m);
    for (const step of claudeSteps) expect(step).toMatch(/^ {8}allowed_bots: \$\{\{ inputs\.allowed-bots \}\}$/m);
  });

  it("keeps a failed Claude step from stopping the job, in every Claude step", () => {
    for (const step of claudeSteps) expect(step).toMatch(/^ {6}continue-on-error: true$/m);
  });

  it("gates each lens slot on its prompt output and gives it the primary step's other arguments", () => {
    const [primary, ...lenses] = claudeSteps;
    const withoutModelAndTurns = (step: string): string[] =>
      (/claude_args: >-\n([\s\S]*?)(?:\n\n|$)/.exec(step)?.[1] ?? "").split("\n").map((line) => line.trim()).filter((line) => !line.startsWith("--model") && !line.startsWith("--max-turns"));

    lenses.forEach((step, index) => {
      expect(step).toContain(`if: steps.claude.outcome == 'success' && steps.gather.outputs.lens_${index + 1}_prompt != ''`);
      expect(withoutModelAndTurns(step)).toEqual(withoutModelAndTurns(primary ?? ""));
    });
  });

  it("copies each pass's transcript to the file the post step reads, before the next pass overwrites it", () => {
    for (const [step, name] of [["claude", "primary"], ["claude_lens_1", "lens-1"], ["claude_lens_2", "lens-2"], ["claude_lens_3", "lens-3"]] as const) {
      const copy = action.split(/^ {4}- name: /m).find((block) => block.includes(`SRC: \${{ steps.${step}.outputs.execution_file }}`));
      expect(copy).toContain(`transcripts/${name}.json`);
      expect(copy).toContain(`if: always() && steps.${step}.outputs.execution_file != ''`);
    }
    const order = [...action.matchAll(/^ {4}- name: (.+)$/gm)].map((match) => match[1]);
    expect(order.slice(order.indexOf("Review with Claude"), order.indexOf("Publish the review") + 1)).toEqual([
      "Review with Claude",
      "Keep the primary transcript",
      "Review with Claude (lens 1)",
      "Keep the lens 1 transcript",
      "Review with Claude (lens 2)",
      "Keep the lens 2 transcript",
      "Review with Claude (lens 3)",
      "Keep the lens 3 transcript",
      "Publish the review",
    ]);
  });
});
