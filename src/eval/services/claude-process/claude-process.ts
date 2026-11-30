import { execFile } from "node:child_process";
import { z } from "zod";
import { ClaudeBinaryUnavailableError } from "#src/eval/services/claude-process/claude-process-errors.js";

const ClaudeRunRequestSchema = z.object({
  args: z.array(z.string()),
  stdin: z.string().describe("The prompt, sent on standard input so no variadic option can take it for a value."),
  cwd: z.string().optional(),
  timeoutMs: z.number().int().positive().optional().describe("Wall-clock limit; the process is interrupted with SIGINT when it passes."),
});
export type ClaudeRunRequest = z.input<typeof ClaudeRunRequestSchema>;

export interface ClaudeRunOutput {
  stdout: string;
  /** True when the wall-clock limit interrupted the process. Whatever it printed before is still returned. */
  timedOut: boolean;
}

/** Runs the Claude Code executable once and collects what it prints. */
export interface ClaudeProcess {
  /**
   * A non-zero exit is not an error: Claude Code exits non-zero for an errored session and still prints its result,
   * which the caller reads, and a process that exits without reading its prompt is not an error either. Only a
   * process that cannot be started throws.
   */
  run(request: ClaudeRunRequest): Promise<ClaudeRunOutput>;
}

const ExecFileClaudeProcessPropsSchema = z.object({
  claudeBin: z.string().min(1).describe("The Claude Code executable, by name on PATH or by path."),
});
export type ExecFileClaudeProcessProps = z.input<typeof ExecFileClaudeProcessPropsSchema>;

/** Claude Code started with `execFile`, so no shell ever sees the arguments. */
export class ExecFileClaudeProcess implements ClaudeProcess {
  private static readonly maxBufferBytes = 512 * 1024 * 1024;

  private readonly props: z.output<typeof ExecFileClaudeProcessPropsSchema>;

  constructor(props: ExecFileClaudeProcessProps) {
    this.props = ExecFileClaudeProcessPropsSchema.parse(props);
  }

  run(request: ClaudeRunRequest): Promise<ClaudeRunOutput> {
    const { args, stdin, cwd, timeoutMs } = ClaudeRunRequestSchema.parse(request);
    const { claudeBin } = this.props;

    return new Promise((resolve, reject) => {
      const child = execFile(
        claudeBin,
        args,
        { cwd, timeout: timeoutMs, killSignal: "SIGINT", encoding: "utf8", maxBuffer: ExecFileClaudeProcess.maxBufferBytes },
        (error, stdout) => {
          if (error !== null && (error as NodeJS.ErrnoException).code === "ENOENT") {
            reject(new ClaudeBinaryUnavailableError({ claudeBin, detail: error.message }));
            return;
          }
          resolve({ stdout, timedOut: error !== null && error.killed === true && error.signal === "SIGINT" });
        },
      );
      child.stdin?.on("error", () => undefined);
      child.stdin?.end(stdin);
    });
  }
}
