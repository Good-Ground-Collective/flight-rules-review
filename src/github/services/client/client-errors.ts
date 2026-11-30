import { z } from "zod";

const GitHubErrorPropsSchema = z.object({
  status: z.number(),
  method: z.string(),
  path: z.string(),
  detail: z.string(),
});
export type GitHubErrorProps = z.input<typeof GitHubErrorPropsSchema>;

/** A GitHub REST or GraphQL call that came back with a failure status. */
export class GitHubError extends Error {
  readonly status: number;
  readonly method: string;
  readonly path: string;
  readonly detail: string;

  constructor(props: GitHubErrorProps) {
    const { status, method, path, detail } = GitHubErrorPropsSchema.parse(props);
    super(`GitHub ${method} ${path} failed with ${status}: ${detail}`);
    this.name = "GitHubError";
    this.status = status;
    this.method = method;
    this.path = path;
    this.detail = detail;
  }
}
