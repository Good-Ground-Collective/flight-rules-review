import { z } from "zod";

const UnknownChangeStatusErrorPropsSchema = z.object({ status: z.string(), path: z.string() });
export type UnknownChangeStatusErrorProps = z.input<typeof UnknownChangeStatusErrorPropsSchema>;

/** Git reported a change letter that has no GitHub file status, so the file cannot be listed. */
export class UnknownChangeStatusError extends Error {
  constructor(props: UnknownChangeStatusErrorProps) {
    const { status, path } = UnknownChangeStatusErrorPropsSchema.parse(props);
    super(`git reported status ${status} for ${path}, which has no pull request file status`);
    this.name = "UnknownChangeStatusError";
  }
}

const MalformedDiffStatErrorPropsSchema = z.object({ output: z.string() });
export type MalformedDiffStatErrorProps = z.input<typeof MalformedDiffStatErrorPropsSchema>;

/** A `git diff --numstat -z` record did not have the `added<TAB>deleted<TAB>path` shape. */
export class MalformedDiffStatError extends Error {
  constructor(props: MalformedDiffStatErrorProps) {
    const { output } = MalformedDiffStatErrorPropsSchema.parse(props);
    super(`unreadable git diff --numstat record: ${JSON.stringify(output)}`);
    this.name = "MalformedDiffStatError";
  }
}
