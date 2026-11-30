import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { z } from "zod";

const LocalOriginRepositoryPropsSchema = z.object({ root: z.string().min(1) });
export type LocalOriginRepositoryProps = z.input<typeof LocalOriginRepositoryPropsSchema>;

export interface OriginCommits {
  baseSha: string;
  sourceSha: string;
  plantPatch: string;
}

export interface WrittenCaseOptions {
  caseId: string;
  patch?: string;
  headSha?: string;
  baseSha?: string;
  sourceSha?: string;
  issues?: { id: string; path: string; line: number; category?: string; description: string }[];
}

/** A throwaway `acme/widgets` origin on disk that stands in for GitHub, plus the case directory that plants a bug in it. */
export class LocalOriginRepository {
  static readonly repo = "acme/widgets";
  static readonly missingHead = "0".repeat(40);

  private readonly props: z.output<typeof LocalOriginRepositoryPropsSchema>;

  constructor(props: LocalOriginRepositoryProps) {
    this.props = LocalOriginRepositoryPropsSchema.parse(props);
  }

  get remoteBaseUrl(): string {
    return `${join(this.props.root, "remote")}/`;
  }

  get casesDir(): string {
    return join(this.props.root, "cases");
  }

  get cacheDir(): string {
    return join(this.props.root, "cache");
  }

  /** Commits a 20-line `quota.txt` and a README as the base, then a source commit that edits line 1; the patch it returns edits line 15. */
  create(): OriginCommits {
    const origin = join(this.props.root, "remote", LocalOriginRepository.repo);
    mkdirSync(origin, { recursive: true });
    this.git(origin, "init", "-q", "-b", "main");

    writeFileSync(join(origin, "quota.txt"), `${this.entries().join("\n")}\n`);
    writeFileSync(join(origin, "README.md"), "# Widgets\n");
    this.git(origin, "add", "-A");
    this.git(origin, "commit", "-q", "-m", "base");
    const baseSha = this.git(origin, "rev-parse", "HEAD");

    writeFileSync(join(origin, "quota.txt"), `${["entry one", ...this.entries().slice(1)].join("\n")}\n`);
    this.git(origin, "commit", "-q", "-a", "-m", "feat: rename the first entry", "-m", "The second paragraph of the message.");
    const sourceSha = this.git(origin, "rev-parse", "HEAD");

    writeFileSync(join(origin, "quota.txt"), `${["entry one", ...this.entries().slice(1, 14), "entry fifteen", ...this.entries().slice(15)].join("\n")}\n`);
    const plantPatch = this.git(origin, "diff");
    this.git(origin, "checkout", "--", ".");

    return { baseSha, sourceSha, plantPatch: `${plantPatch}\n` };
  }

  writeCase(options: WrittenCaseOptions, commits: OriginCommits): void {
    const directory = join(this.casesDir, options.caseId);
    mkdirSync(directory, { recursive: true });
    writeFileSync(join(directory, "plant.patch"), options.patch ?? commits.plantPatch);
    writeFileSync(
      join(directory, "case.json"),
      JSON.stringify(
        {
          eval: {
            id: options.caseId,
            repo: LocalOriginRepository.repo,
            base_sha: options.baseSha ?? commits.baseSha,
            head_sha: options.headSha ?? LocalOriginRepository.missingHead,
            dataset: "planted-bugs-v1",
            exhaustive: false,
            issues: options.issues ?? [{ id: "i1", path: "quota.txt", line: 15, description: "The fifteenth entry was rewritten." }],
          },
          source: { commit_sha: options.sourceSha ?? commits.sourceSha, license: "MIT" },
          plant: { patch: "plant.patch", classes: ["swallowed-error"] },
          pull: { title: "Rename the first entry", body: "Renames it." },
        },
        null,
        2,
      ),
    );
  }

  private entries(): string[] {
    return Array.from({ length: 20 }, (_, index) => `entry ${index + 1}`);
  }

  private git(cwd: string, ...args: string[]): string {
    return execFileSync("git", ["-c", "user.name=origin", "-c", "user.email=o@o.invalid", "-c", "commit.gpgSign=false", ...args], {
      cwd,
      encoding: "utf8",
    }).trim();
  }
}
