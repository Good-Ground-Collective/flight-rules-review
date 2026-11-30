import { describe, expect, it } from "vitest";
import { z } from "zod";
import { decisionOwnerParser } from "#src/config/services/decision-owners/decision-owner-parser.js";

describe("decision owner parser", () => {
  it("maps empty and whitespace input to no owners", () => {
    expect(decisionOwnerParser.parse("")).toEqual({});
    expect(decisionOwnerParser.parse("  \n ")).toEqual({});
    expect(decisionOwnerParser.parse(" , @ ")).toEqual({});
  });

  it("maps a login list to every decision owner", () => {
    expect(decisionOwnerParser.parse("@alice, bob")).toEqual({ "*": ["alice", "bob"] });
    expect(decisionOwnerParser.parse("alice\nbob carol")).toEqual({ "*": ["alice", "bob", "carol"] });
  });

  it("parses a JSON owner map, trimming surrounding whitespace", () => {
    expect(decisionOwnerParser.parse('{"security owner":["carol"]}')).toEqual({ "security owner": ["carol"] });
    expect(decisionOwnerParser.parse('  {"a":["b"]}\n')).toEqual({ a: ["b"] });
    expect(decisionOwnerParser.parse("{}")).toEqual({});
  });

  it("rejects an owner map with an empty login list", () => {
    expect(() => decisionOwnerParser.parse('{"x":[]}')).toThrow(z.ZodError);
  });

  it("reports malformed JSON as a validation error naming the decision-owners input", () => {
    let error: unknown;
    try {
      decisionOwnerParser.parse("{not json");
    } catch (caught) {
      error = caught;
    }
    expect(error).toBeInstanceOf(z.ZodError);
    expect((error as z.ZodError).message).toContain("decision-owners");
  });
});
