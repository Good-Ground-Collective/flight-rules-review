import { describe, expect, it } from "vitest";
import { PolicyDecisionAuthority } from "#src/authority/services/decision-authority/decision-authority.js";

describe("PolicyDecisionAuthority", () => {
  const authority = new PolicyDecisionAuthority();

  describe("ownersFor", () => {
    it("prefers the exact role over the wildcard", () => {
      const policy = { owners: { security: ["sam"], "*": ["wendy"] }, requireMapping: false };
      expect(authority.ownersFor(policy, "security")).toEqual(["sam"]);
    });

    it("falls back to the wildcard for an unmapped role", () => {
      const policy = { owners: { "*": ["wendy"] }, requireMapping: false };
      expect(authority.ownersFor(policy, "security")).toEqual(["wendy"]);
    });

    it("returns nothing when no entry and no wildcard match", () => {
      const policy = { owners: { security: ["sam"] }, requireMapping: false };
      expect(authority.ownersFor(policy, "product")).toBeUndefined();
    });
  });

  describe("describePolicy", () => {
    it("lists each mapping and the independent sign-off fallback", () => {
      const policy = { owners: { security: ["sam", "ann"], "*": ["wendy"] }, requireMapping: false };
      expect(authority.describePolicy(policy, "octocat")).toBe(
        [
          "Decision authority (trusted action configuration, never PR content):",
          "- `security`: @sam, @ann",
          "- any decision owner: @wendy",
          "Fallback (independent sign-off, not proof of policy ownership): a human with write, maintain or admin access who is not the PR author (@octocat).",
          "Bots never supply authorization.",
        ].join("\n"),
      );
    });

    it("says there is no mapping when the policy has none", () => {
      const text = authority.describePolicy({ owners: {}, requireMapping: false }, "octocat");
      expect(text).toContain("- no explicit owner mapping");
    });

    it("states that nothing falls back when a mapping is required", () => {
      const text = authority.describePolicy({ owners: { "*": ["wendy"] }, requireMapping: true }, "octocat");
      expect(text).toContain("No fallback: a decision whose owner has no mapping stays open.");
      expect(text).not.toContain("independent sign-off");
    });
  });
});
