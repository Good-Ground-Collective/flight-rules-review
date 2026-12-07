import { existsSync, readFileSync } from "node:fs";
import { z } from "zod";
import type { Baseline } from "#src/eval/baseline/models/baseline/baseline.js";
import { BaselineJsonSchema } from "#src/eval/baseline/schemas/baseline-file/baseline-file-schema.js";
import { BaselineInvalidError, BaselineMissingError, BaselineUnreadableError } from "#src/eval/baseline/services/baseline-source/baseline-source-errors.js";

/** Where a recorded run to compare with comes from. */
export interface BaselineSource {
  /** Loads the baseline at the path. Throws `BaselineMissingError` when there is no such file, `BaselineUnreadableError` when it cannot be read and `BaselineInvalidError` when it is not a metrics file. */
  load(path: string): Baseline;
}

export class FileBaselineSource implements BaselineSource {
  load(path: string): Baseline {
    if (!existsSync(path)) throw new BaselineMissingError({ path });

    const parsed = BaselineJsonSchema.safeParse(this.read(path));
    if (!parsed.success) throw new BaselineInvalidError({ path, detail: z.prettifyError(parsed.error) });

    return parsed.data;
  }

  private read(path: string): string {
    try {
      return readFileSync(path, "utf8");
    } catch (error) {
      throw new BaselineUnreadableError({ path, detail: error instanceof Error ? error.message : String(error) });
    }
  }
}

export const baselineSource: BaselineSource = new FileBaselineSource();
