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

  it("names the prompt files it renders from", () => {
    const files = reviewerPrompt.promptFiles("/kit");

    expect(files).toMatchObject({ reviewer: join("/kit", "prompts", "reviewer.md"), lensTemplate: join("/kit", "prompts", "lens.md") });
    expect(files.lensFocus("design")).toBe(join("/kit", "prompts", "lenses", "design.md"));
  });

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

  describe("a lens pass", () => {
    const lensKit = (): string => {
      const kitHome = kitWith("primary template");
      mkdirSync(join(kitHome, "prompts", "lenses"));
      writeFileSync(join(kitHome, "prompts", "lens.md"), "Lens {{LENS_NAME}} on #{{PR_NUMBER}}: {{LENS_FOCUS}} | {{FILE_COVERAGE}}");
      writeFileSync(join(kitHome, "prompts", "lenses", "design.md"), "Look at design for {{HEAD_SHA}}.\n");
      return kitHome;
    };

    it("renders the lens template with the lens's addendum and the shared placeholders", () => {
      const prompt = reviewerPrompt.render({ kitHome: lensKit(), prNumber: 4, repository: "o/r", contextDir: "/c", trustedRef: "t", headSha: "h9", requireFileCoverage: false, lens: "design" });

      expect(prompt).toContain("Lens design on #4: Look at design for h9. | **File coverage is optional here.**");
      expect(prompt).not.toContain("primary template");
    });

    it("leaves the primary template untouched when no lens is given", () => {
      expect(reviewerPrompt.render({ kitHome: lensKit(), prNumber: 4, repository: "o/r", contextDir: "/c", trustedRef: "t", headSha: "h", requireFileCoverage: false })).toBe("primary template");
    });
  });

  it("leaves text without placeholders untouched", () => {
    const kitHome = kitWith("no markers here");

    expect(reviewerPrompt.render({ kitHome, prNumber: 1, repository: "o/r", contextDir: "/c", trustedRef: "t", headSha: "h", requireFileCoverage: false })).toBe("no markers here");
  });
});
