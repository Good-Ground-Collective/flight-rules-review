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

  it("reports malformed JSON as a validation error carrying the parser's own message", () => {
    expect(() => decisionOwnerParser.parse("{not json")).toThrow(z.ZodError);
    expect(() => decisionOwnerParser.parse("{not json")).toThrow(/The decision-owners input is not valid JSON/);
  });
});
