import { execFile } from "node:child_process";
import { z } from "zod";
import { ClaudeBinaryUnavailableError } from "#src/eval/services/claude-process/claude-process-errors.js";

const ClaudeRunRequestSchema = z.object({
  args: z.array(z.string()),
  stdin: z.string().describe("The prompt, sent on standard input so no variadic option can take it for a value."),
  cwd: z.string().optional(),
  timeoutMs: z.number().int().positive().optional().describe("Wall-clock limit; the process is interrupted with SIGINT when it passes, and killed if it ignores that."),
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
  killGraceMs: z.number().int().positive().default(10_000).describe("How long an interrupted process may take to exit before it is killed with SIGKILL."),
});
export type ExecFileClaudeProcessProps = z.input<typeof ExecFileClaudeProcessPropsSchema>;

/**
 * Claude Code started with `execFile`, so no shell ever sees the arguments. A run past its wall-clock limit is
 * interrupted with SIGINT and, when it has not exited after the grace period, killed with SIGKILL. The run is reported
 * as timed out because the limit fired while the process was alive, whatever signal or exit code the process ended with.
 */
export class ExecFileClaudeProcess implements ClaudeProcess {
  private static readonly maxBufferBytes = 512 * 1024 * 1024;

  private readonly props: z.output<typeof ExecFileClaudeProcessPropsSchema>;

  constructor(props: ExecFileClaudeProcessProps) {
    this.props = ExecFileClaudeProcessPropsSchema.parse(props);
  }

  run(request: ClaudeRunRequest): Promise<ClaudeRunOutput> {
    const { args, stdin, cwd, timeoutMs } = ClaudeRunRequestSchema.parse(request);
    const { claudeBin, killGraceMs } = this.props;

    return new Promise((resolve, reject) => {
      const timers: NodeJS.Timeout[] = [];
      let timedOut = false;

      const child = execFile(claudeBin, args, { cwd, encoding: "utf8", maxBuffer: ExecFileClaudeProcess.maxBufferBytes }, (error, stdout) => {
        timers.forEach((timer) => clearTimeout(timer));
        if (error !== null && (error as NodeJS.ErrnoException).code === "ENOENT") {
          reject(new ClaudeBinaryUnavailableError({ claudeBin, detail: error.message }));
          return;
        }
        resolve({ stdout, timedOut });
      });

      if (timeoutMs !== undefined) {
        timers.push(
          setTimeout(() => {
            timedOut = child.kill("SIGINT");
            timers.push(setTimeout(() => child.kill("SIGKILL"), killGraceMs));
          }, timeoutMs),
        );
      }
      child.stdin?.on("error", () => undefined);
      child.stdin?.end(stdin);
    });
  }
}
