import { z } from "zod";

const ClaudeBinaryUnavailableErrorPropsSchema = z.object({ claudeBin: z.string(), detail: z.string() });
export type ClaudeBinaryUnavailableErrorProps = z.input<typeof ClaudeBinaryUnavailableErrorPropsSchema>;

/** The Claude Code executable could not be started. */
export class ClaudeBinaryUnavailableError extends Error {
  constructor(props: ClaudeBinaryUnavailableErrorProps) {
    const { claudeBin, detail } = ClaudeBinaryUnavailableErrorPropsSchema.parse(props);
    super(`could not start ${claudeBin}: ${detail}`);
    this.name = "ClaudeBinaryUnavailableError";
  }
}
