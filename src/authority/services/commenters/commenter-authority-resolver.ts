import { z } from "zod";
import type { AuthorityPolicy, CommenterAuthority } from "#src/authority/models/policy/authority-policy.js";
import type { GitHubClient } from "#src/github/services/client/client.js";
import type { GitHubUser } from "#src/pull-request/models/wire/pull-request-wire.js";
import { accountClassifier } from "#src/pull-request/services/account-classifier/account-classifier.js";

/** Resolves who among the PR's commenters can answer a decision, for the reviewer's context. */
export interface CommenterAuthorityResolver {
  resolve(prAuthorId: number, users: GitHubUser[]): Promise<CommenterAuthority[]>;
}

const GitHubCommenterAuthorityResolverPropsSchema = z.object({
  client: z.custom<GitHubClient>((value) => typeof value === "object" && value !== null),
  repo: z.string().describe("The repository as owner/name."),
  policy: z.custom<AuthorityPolicy>((value) => typeof value === "object" && value !== null),
});
export type GitHubCommenterAuthorityResolverProps = z.input<typeof GitHubCommenterAuthorityResolverPropsSchema>;

/** Resolves commenter authority from the owner mapping, then the repository permission API. */
export class GitHubCommenterAuthorityResolver implements CommenterAuthorityResolver {
  private static readonly writerPermissions = ["admin", "maintain", "write"];
  private readonly props: z.output<typeof GitHubCommenterAuthorityResolverPropsSchema>;

  constructor(props: GitHubCommenterAuthorityResolverProps) {
    this.props = GitHubCommenterAuthorityResolverPropsSchema.parse(props);
  }

  async resolve(prAuthorId: number, users: GitHubUser[]): Promise<CommenterAuthority[]> {
    const mapped = new Set(Object.values(this.props.policy.owners).flat().map((login) => login.toLowerCase()));
    const unique = [...new Map(users.map((user) => [user.id, user])).values()];

    return Promise.all(unique.map((user) => this.resolveOne(user, prAuthorId, mapped)));
  }

  private async resolveOne(user: GitHubUser, prAuthorId: number, mapped: Set<string>): Promise<CommenterAuthority> {
    const human = accountClassifier.isHuman(user);
    const base = { login: user.login, id: user.id, human };
    if (!human) return { ...base, decides: false, basis: "bot or app account" };
    if (mapped.has(user.login.toLowerCase()))
      return { ...base, decides: true, basis: "explicit decision-owner mapping (only for the roles it maps)" };
    if (this.props.policy.requireMapping) return { ...base, decides: false, basis: "not in the required owner mapping" };
    if (user.id === prAuthorId) return { ...base, decides: false, basis: "PR author" };

    try {
      const { permission } = await this.props.client.get<{ permission: string }>(
        `/repos/${this.props.repo}/collaborators/${encodeURIComponent(user.login)}/permission`,
      );
      const writer = GitHubCommenterAuthorityResolver.writerPermissions.includes(permission);
      return {
        ...base,
        decides: writer,
        basis: writer ? `independent repository ${permission} access (fallback)` : `repository ${permission} access`,
      };
    } catch {
      return { ...base, decides: false, basis: "repository permission could not be read" };
    }
  }
}
