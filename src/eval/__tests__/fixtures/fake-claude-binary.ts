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
}

/** A shell script that stands in for the `claude` executable and records how it was called. */
export class FakeClaudeBinary {
  private readonly root = mkdtempSync(join(tmpdir(), "fake-claude-"));

  install(script: FakeClaudeScript): string {
    const directory = join(this.root, String(Math.random()).slice(2));
    mkdirSync(directory);
    writeFileSync(join(directory, "stdout.txt"), script.stdout);
    (script.sequence ?? []).forEach((text, call) => writeFileSync(join(directory, `stdout-${call}.txt`), text));
    const tail = script.hangSeconds === undefined ? `exit ${script.exitCode ?? 0}` : `exec sleep ${script.hangSeconds}`;
    const path = join(directory, "claude");
    writeFileSync(
      path,
      [
        "#!/bin/sh",
        'dir=$(dirname "$0")',
        'printf \'%s\\n\' "$@" > "$dir/args.txt"',
        'cat > "$dir/stdin.txt"',
        'pwd -P > "$dir/cwd.txt"',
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

  args(binary: string): string[] {
    return readFileSync(join(binary, "..", "args.txt"), "utf8").trimEnd().split("\n");
  }

  stdin(binary: string): string {
    return readFileSync(join(binary, "..", "stdin.txt"), "utf8");
  }

  workingDirectory(binary: string): string {
    return readFileSync(join(binary, "..", "cwd.txt"), "utf8").trim();
  }

  dispose(): void {
    rmSync(this.root, { recursive: true, force: true });
  }
}
