import { z } from "zod";
import { GitHubReviewVerifier } from "@good-ground-collective/flight-rules/review";
import type {
  ActionableFinding,
  DecisionAnswer,
  ReviewEvidence,
  ReviewVerifier,
} from "@good-ground-collective/flight-rules/review";
import type { AuthorityPolicy } from "#src/authority/models/policy/authority-policy.js";
import { decisionAuthority } from "#src/authority/services/decision-authority/decision-authority.js";
import type { GitHubClient } from "#src/github/services/client/client.js";

const ActionReviewVerifierPropsSchema = z.object({
  client: z.custom<GitHubClient>((value) => typeof value === "object" && value !== null),
  repo: z.string().describe("The repository as owner/name."),
  prNumber: z.number(),
  prAuthorId: z.number(),
  policy: z.custom<AuthorityPolicy>((value) => typeof value === "object" && value !== null),
});
export type ActionReviewVerifierProps = z.input<typeof ActionReviewVerifierPropsSchema>;

/**
 * Delegates evidence checks to flight-rules' GitHubReviewVerifier and adds the `*` owner wildcard by
 * handing it an exact-role mapping for the finding being decided. GitHubReviewVerifier reads the raw
 * GraphQL envelope (`result.data`), so the API adapter wraps each GraphQL result in `data`.
 */
export class ActionReviewVerifier implements ReviewVerifier {
  private readonly props: z.output<typeof ActionReviewVerifierPropsSchema>;
  private readonly base: ConstructorParameters<typeof GitHubReviewVerifier>[0];
  private readonly inner: GitHubReviewVerifier;

  constructor(props: ActionReviewVerifierProps) {
    this.props = ActionReviewVerifierPropsSchema.parse(props);

    const { client } = this.props;
    this.base = {
      repo: this.props.repo,
      prNumber: this.props.prNumber,
      prAuthorId: this.props.prAuthorId,
      requireMapping: this.props.policy.requireMapping,
      api: {
        get: (path: string) => client.get(path),
        graphql: async (query: string, variables: Record<string, string | number>) => ({
          data: await client.graphql(query, variables),
        }),
      },
    };

    this.inner = new GitHubReviewVerifier({ ...this.base, owners: {} });
  }

  verify(evidence: ReviewEvidence, headSha: string): Promise<boolean> {
    return this.inner.verify(evidence, headSha);
  }

  dismissal(evidence: ReviewEvidence): Promise<boolean> {
    return this.inner.dismissal(evidence);
  }

  authorize(answer: DecisionAnswer, finding: ActionableFinding): Promise<boolean> {
    if (finding.type !== "decide") return this.inner.authorize(answer, finding);

    const owners = decisionAuthority.ownersFor(this.props.policy, finding.decision_owner);
    const verifier = new GitHubReviewVerifier({
      ...this.base,
      owners: owners === undefined ? {} : { [finding.decision_owner]: owners },
    });
    return verifier.authorize(answer, finding);
  }
}
