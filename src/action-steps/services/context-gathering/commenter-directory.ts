import { z } from "zod";
import type { CommenterAuthority } from "#src/authority/models/policy/authority-policy.js";
import type { GitHubUser } from "#src/pull-request/models/wire/pull-request-wire.js";
import { accountClassifier } from "#src/pull-request/services/account-classifier/account-classifier.js";

/** Who each person on the pull request is, and whether they may answer a decision. */
export interface CommenterDirectory {
  /** A commenter's resolved authority, or an "unknown" entry for someone the resolver never saw. A missing user is `null`. */
  person(user: GitHubUser | null): CommenterAuthority | null;
}

const AuthorityCommenterDirectoryPropsSchema = z.object({
  authority: z.array(z.custom<CommenterAuthority>((value) => typeof value === "object" && value !== null)),
});
export type AuthorityCommenterDirectoryProps = z.input<typeof AuthorityCommenterDirectoryPropsSchema>;

/** The directory built from the resolved commenter authority. */
export class AuthorityCommenterDirectory implements CommenterDirectory {
  private readonly byId: Map<number, CommenterAuthority>;

  constructor(props: AuthorityCommenterDirectoryProps) {
    const { authority } = AuthorityCommenterDirectoryPropsSchema.parse(props);
    this.byId = new Map(authority.map((entry) => [entry.id, entry]));
  }

  person(user: GitHubUser | null): CommenterAuthority | null {
    if (user === null) return null;
    return this.byId.get(user.id) ?? { login: user.login, id: user.id, human: accountClassifier.isHuman(user), decides: false, basis: "unknown" };
  }
}
