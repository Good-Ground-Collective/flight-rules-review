import { UnexpectedFakeCallError } from "#src/github/__tests__/fixtures/fake-client-errors.js";
import type { PullRequest } from "#src/pull-request/models/wire/pull-request-wire.js";
import type { PullSnapshot } from "#src/pull-request/models/snapshot/pull-snapshot.js";
import type { PullSnapshotSource } from "#src/pull-request/services/snapshot/pull-snapshot-source.js";
import { reviewFixtures } from "#src/review/__tests__/fixtures/review-fixtures.js";

/** Reports one canned pull request; a full snapshot is never asked for. */
export class FakePullSource implements PullSnapshotSource {
  current: PullRequest = reviewFixtures.snapshot().pull;

  async pull(): Promise<PullRequest> {
    return this.current;
  }

  async snapshot(): Promise<PullSnapshot> {
    throw new UnexpectedFakeCallError({ call: "snapshot" });
  }
}
