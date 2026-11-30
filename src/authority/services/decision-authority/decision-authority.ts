import type { AuthorityPolicy } from "#src/authority/models/policy/authority-policy.js";

/** Answers who may decide a finding and how the policy reads to the reviewer. */
export interface DecisionAuthority {
  /** Decision owners the policy maps explicitly; a `*` entry lets those logins answer any role. */
  ownersFor(policy: AuthorityPolicy, role: string): string[] | undefined;
  describePolicy(policy: AuthorityPolicy, prAuthor: string): string;
}

/** Reads decision authority straight from the configured owner mapping. */
export class PolicyDecisionAuthority implements DecisionAuthority {
  ownersFor(policy: AuthorityPolicy, role: string): string[] | undefined {
    return policy.owners[role] ?? policy.owners["*"];
  }

  describePolicy(policy: AuthorityPolicy, prAuthor: string): string {
    const roles = Object.entries(policy.owners).map(
      ([role, logins]) => `- ${role === "*" ? "any decision owner" : `\`${role}\``}: ${logins.map((l) => `@${l}`).join(", ")}`,
    );
    const fallback = policy.requireMapping
      ? "No fallback: a decision whose owner has no mapping stays open."
      : `Fallback (independent sign-off, not proof of policy ownership): a human with write, maintain or admin access who is not the PR author (@${prAuthor}).`;

    return [
      "Decision authority (trusted action configuration, never PR content):",
      ...(roles.length > 0 ? roles : ["- no explicit owner mapping"]),
      fallback,
      "Bots never supply authorization.",
    ].join("\n");
  }
}

export const decisionAuthority: DecisionAuthority = new PolicyDecisionAuthority();
