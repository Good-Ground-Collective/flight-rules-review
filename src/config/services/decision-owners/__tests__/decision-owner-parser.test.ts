import { describe, expect, it } from "vitest";
import { decisionOwnerParser } from "#src/config/services/decision-owners/decision-owner-parser.js";

describe("decision owner parser", () => {
  it("parses owner maps and login lists", () => {
    expect(decisionOwnerParser.parse("")).toEqual({});
    expect(decisionOwnerParser.parse("@alice, bob")).toEqual({ "*": ["alice", "bob"] });
    expect(decisionOwnerParser.parse('{"security owner":["carol"]}')).toEqual({ "security owner": ["carol"] });
    expect(() => decisionOwnerParser.parse('{"x":[]}')).toThrow();
  });
});
