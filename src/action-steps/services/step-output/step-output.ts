import { appendFileSync } from "node:fs";
import { z } from "zod";

/** Passes values to the later steps of the workflow job. */
export interface StepOutput {
  /** Sets an output that may span several lines, such as the reviewer prompt. */
  set(name: string, value: string): void;
  /** Sets a single-line output. */
  setLine(name: string, value: string): void;
}

const GitHubStepOutputPropsSchema = z.object({
  file: z.string().describe("The file GitHub Actions reads step outputs from (`GITHUB_OUTPUT`)."),
});
export type GitHubStepOutputProps = z.input<typeof GitHubStepOutputPropsSchema>;

/** Step outputs appended to the `GITHUB_OUTPUT` file. */
export class GitHubStepOutput implements StepOutput {
  private readonly props: z.output<typeof GitHubStepOutputPropsSchema>;

  constructor(props: GitHubStepOutputProps) {
    this.props = GitHubStepOutputPropsSchema.parse(props);
  }

  set(name: string, value: string): void {
    const delimiter = `EOF_${Math.random().toString(36).slice(2)}`;
    appendFileSync(this.props.file, `${name}<<${delimiter}\n${value}\n${delimiter}\n`);
  }

  setLine(name: string, value: string): void {
    appendFileSync(this.props.file, `${name}=${value}\n`);
  }
}
