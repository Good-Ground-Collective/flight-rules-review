import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { z } from "zod";
import { GatherStateSchema, type GatherState } from "#src/action-steps/models/gather-state/gather-state.js";
import { InvalidGatherStateError } from "#src/action-steps/services/gather-state/gather-state-errors.js";

/** The hand-off from the gather step to the post step. */
export interface GatherStateFile {
  write(state: GatherState): void;
  /** Parses the saved state; a file of the wrong shape throws `InvalidGatherStateError`. */
  read(): GatherState;
}

const JsonGatherStateFilePropsSchema = z.object({
  directory: z.string().describe("The step output directory that holds `gather-state.json`."),
});
export type JsonGatherStateFileProps = z.input<typeof JsonGatherStateFilePropsSchema>;

/** The gather state saved as `gather-state.json`. */
export class JsonGatherStateFile implements GatherStateFile {
  private readonly file: string;

  constructor(props: JsonGatherStateFileProps) {
    this.file = join(JsonGatherStateFilePropsSchema.parse(props).directory, "gather-state.json");
  }

  write(state: GatherState): void {
    writeFileSync(this.file, JSON.stringify(state, null, 2));
  }

  read(): GatherState {
    const parsed = GatherStateSchema.safeParse(JSON.parse(readFileSync(this.file, "utf8")));
    if (!parsed.success) throw new InvalidGatherStateError({ file: this.file, detail: z.prettifyError(parsed.error) });
    return parsed.data;
  }
}
