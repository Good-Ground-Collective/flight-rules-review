import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { reviewerPrompt } from "#src/action-steps/services/prompt-rendering/reviewer-prompt.js";

describe("TemplateReviewerPrompt", () => {
  const kitWith = (template: string): string => {
    const kitHome = mkdtempSync(join(tmpdir(), "prompt-kit-"));
    mkdirSync(join(kitHome, "prompts"));
    writeFileSync(join(kitHome, "prompts", "reviewer.md"), template);
    return kitHome;
  };

  it("replaces every occurrence of each placeholder", () => {
    const kitHome = kitWith("#{{PR_NUMBER}} in {{REPOSITORY}}; read {{CONTEXT_DIR}} at {{TRUSTED_REF}}; head {{HEAD_SHA}}; again {{HEAD_SHA}} #{{PR_NUMBER}}");

    const prompt = reviewerPrompt.render({ kitHome, prNumber: 7, repository: "o/r", contextDir: "/ctx", trustedRef: "base1", headSha: "head1", requireFileCoverage: false });

    expect(prompt).toBe("#7 in o/r; read /ctx at base1; head head1; again head1 #7");
  });

  it("asks for optional file coverage when coverage is not required", () => {
    const kitHome = kitWith("- {{FILE_COVERAGE}}");

    const prompt = reviewerPrompt.render({ kitHome, prNumber: 1, repository: "o/r", contextDir: "/c", trustedRef: "t", headSha: "h", requireFileCoverage: false });

    expect(prompt).toContain("File coverage is optional here.");
    expect(prompt).not.toContain("required");
  });

  it("asks for every changed file when file coverage is required", () => {
    const kitHome = kitWith("- {{FILE_COVERAGE}}");

    const prompt = reviewerPrompt.render({ kitHome, prNumber: 1, repository: "o/r", contextDir: "/c", trustedRef: "t", headSha: "h", requireFileCoverage: true });

    expect(prompt).toContain("File coverage is required.");
    expect(prompt).toContain("listed twice, makes the pass INCOMPLETE");
    expect(prompt).not.toContain("optional");
  });

  it("leaves text without placeholders untouched", () => {
    const kitHome = kitWith("no markers here");

    expect(reviewerPrompt.render({ kitHome, prNumber: 1, repository: "o/r", contextDir: "/c", trustedRef: "t", headSha: "h", requireFileCoverage: false })).toBe("no markers here");
  });
});
