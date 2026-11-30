import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

export interface FakeClaudeScript {
  /** What the fake prints on standard output. */
  stdout: string;
  /** When set, call N (from zero) prints `sequence[N]` instead of `stdout`; calls past the end print `stdout`. */
  sequence?: string[];
  exitCode?: number;
  /** When set, the fake prints `stdout` and then hangs this many seconds, as a stuck session would. */
  hangSeconds?: number;
  /**
   * With `hangSeconds`, keeps the fake's own shell alive while it hangs: `exit-130` makes it leave with status 130 when
   * interrupted, as a CLI that traps SIGINT does; `ignore` makes it survive SIGINT until killed.
   */
  onInterrupt?: "exit-130" | "ignore";
}

/** A shell script that stands in for the `claude` executable and records how it was called. */
export class FakeClaudeBinary {
  private readonly root = mkdtempSync(join(tmpdir(), "fake-claude-"));

  install(script: FakeClaudeScript): string {
    const directory = join(this.root, String(Math.random()).slice(2));
    mkdirSync(directory);
    writeFileSync(join(directory, "stdout.txt"), script.stdout);
    (script.sequence ?? []).forEach((text, call) => writeFileSync(join(directory, `stdout-${call}.txt`), text));
    const tail = this.tail(script);
    const path = join(directory, "claude");
    writeFileSync(
      path,
      [
        "#!/bin/sh",
        'dir=$(dirname "$0")',
        'printf \'%s\\n\' "$@" > "$dir/args.txt"',
        'cat > "$dir/stdin.txt"',
        'pwd -P > "$dir/cwd.txt"',
        'ls -A > "$dir/cwd-entries.txt"',
        'call=$(cat "$dir/calls.txt" 2>/dev/null || echo 0)',
        'echo $((call + 1)) > "$dir/calls.txt"',
        'if [ -f "$dir/stdout-$call.txt" ]; then cat "$dir/stdout-$call.txt"; else cat "$dir/stdout.txt"; fi',
        tail,
        "",
      ].join("\n"),
    );
    chmodSync(path, 0o755);
    return path;
  }

  private tail(script: FakeClaudeScript): string {
    if (script.hangSeconds === undefined) return `exit ${script.exitCode ?? 0}`;
    if (script.onInterrupt === undefined) return `exec sleep ${script.hangSeconds}`;

    const trap = script.onInterrupt === "exit-130" ? "trap 'exit 130' INT" : "trap '' INT";
    return [trap, `sleep ${script.hangSeconds} >/dev/null 2>&1 &`, "wait"].join("\n");
  }

  args(binary: string): string[] {
    return readFileSync(join(binary, "..", "args.txt"), "utf8").trimEnd().split("\n");
  }

  stdin(binary: string): string {
    return readFileSync(join(binary, "..", "stdin.txt"), "utf8");
  }

  workingDirectory(binary: string): string {
    return readFileSync(join(binary, "..", "cwd.txt"), "utf8").trim();
  }

  calls(binary: string): number {
    return Number(readFileSync(join(binary, "..", "calls.txt"), "utf8").trim());
  }

  workingDirectoryEntries(binary: string): string[] {
    return readFileSync(join(binary, "..", "cwd-entries.txt"), "utf8").split("\n").filter((entry) => entry !== "");
  }

  dispose(): void {
    rmSync(this.root, { recursive: true, force: true });
  }
}
