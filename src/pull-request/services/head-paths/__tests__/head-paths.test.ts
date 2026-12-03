import { describe, expect, it } from "vitest";
import { headPaths } from "#src/pull-request/services/head-paths/head-paths.js";

describe("StatusHeadPaths", () => {
  it("leaves out removed files and names a renamed file by its new path", () => {
    const files = [
      { filename: "src/added.ts", status: "added" },
      { filename: "src/gone.ts", status: "removed" },
      { filename: "src/new-name.ts", status: "renamed", previous_filename: "src/old-name.ts" },
      { filename: "src/edited.ts", status: "modified" },
    ];

    expect(headPaths.of(files)).toEqual(["src/added.ts", "src/new-name.ts", "src/edited.ts"]);
  });

  it("returns nothing for a change that only removes files", () => {
    expect(headPaths.of([{ filename: "a.ts", status: "removed" }])).toEqual([]);
  });
});
