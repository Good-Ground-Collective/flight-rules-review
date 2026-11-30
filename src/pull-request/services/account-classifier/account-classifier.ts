import type { GitHubUser } from "#src/pull-request/models/wire/pull-request-wire.js";

/** Tells people apart from bots and apps. */
export interface AccountClassifier {
  isHuman(user: GitHubUser | null): boolean;
}

/** Classifies by the account type GitHub reports. */
export class GitHubAccountClassifier implements AccountClassifier {
  isHuman(user: GitHubUser | null): boolean {
    return user !== null && user.type === "User";
  }
}

export const accountClassifier: AccountClassifier = new GitHubAccountClassifier();
