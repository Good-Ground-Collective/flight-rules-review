# planted-bugs-hard-v1

A second planted-bug dataset, aimed at the bug kinds `planted-bugs-v1` rarely exercises: a test the pull request says it adds but the diff does not contain, and a defect that shows only when two files are read together. Each folder under `cases/` is one case: a `case.json` and the `plant.patch` that recreates its reviewed head from a public source commit. `planted-bugs-v1` is unchanged, so its recorded baseline stays valid.

Rebuild and check every head with `EVAL_DATASET=planted-bugs-hard npm run eval:build -- --all`. Review the cases by setting `EVAL_DATASET=planted-bugs-hard` on an eval run; a comparison across both datasets runs each with its own value.

## Cases

Ten cases, each with one issue. Six plant a missing test and four plant a cross-file defect. Seven come from `Good-Ground-Collective/dash`, one from `preflight` and two from `flight-rules` `src/`. Every source commit is distinct and none is used by a `planted-bugs-v1` case.

| Case | Class | Defect |
| --- | --- | --- |
| `dash-summary-retention-boundary-tests-missing` | missing-test | The year-rollover and non-UTC-zone retention tests the PR names are gone. |
| `dash-awaiting-read-comparison-untested` | missing-test | The Postgres test for a stored read older than its request is gone, and the startup tests use the in-memory repository. |
| `dash-records-for-personal-filter-untested` | missing-test | The `recordsFor` test for a stored personal-account error is gone. |
| `dash-personal-note-without-account-list-untested` | missing-test | The web case that shows the personal-account note with an empty account list is gone. |
| `preflight-service-shape-indirect-return-untested` | missing-test | The two indirect-return cases are gone, leaving 10 valid and 9 invalid cases where the PR says 11 and 10. |
| `flight-rules-request-review-failure-exit-untested` | missing-test | The command test for the non-zero exit on a failed reviewer request is gone. |
| `dash-waiting-heartbeat-keeps-stopped-item` | cross-file | `HeartbeatResumedRule` skips waiting sessions, so a waiting session that resumes keeps the stopped item the watchdog change can now open. |
| `dash-runs-since-drops-ownerless-runs` | cross-file | `runsSince` requires a non-null owner, while the PR's migration makes deleted users' runs ownerless and `spentSince` still counts them. |
| `dash-replaced-rows-skips-created-at` | cross-file | The shared upsert helper no longer overwrites `createdAt`, so the PR's migration backfill is never replaced by GitHub's value. |
| `flight-rules-moved-gate-drops-start-line` | cross-file | The gate the PR says it moved unchanged no longer passes `start_line` to `touches`. |

## Pull request fields

`pull.title` and `pull.body` hold the source pull request's title and its full body, ending with one newline, as the live reviewer would see them. Bodies are not cut at any section. Most keep an `## OTS Materials` section. Those sections report what the author verified, so in the six missing-test cases they describe the tests the plant removes; none of them names the rule or defect a plant breaks.

## Missing-test anchors

A missing-test defect has two legitimate places for a finding: the code that lost its test, and the test file where the test belongs. Every `missing-test` issue therefore names one in `path` and `line` and the other in `also_at`, and the scorer offers the judge a finding near either. Before `also_at`, a reviewer that flagged the missing test on the other file was scored as missing it; this is why `flight-rules-stage-deleted-paths-missing-test`, `dash-records-for-personal-filter-untested` and `preflight-service-shape-indirect-return-untested` looked like perennial misses.

## Known skews

- The six-line distance from the source commit's own edits holds for only 3 of the 10 cases, the three cross-file plants in `dash`. The other seven have no hunk of their own to measure from, as the next two points explain.
- The six missing-test plants delete tests that the pull request itself adds, which is what "claims behaviour is tested" needs. They edit no pre-existing line, so base-to-head shows the pull request's test code minus those tests and no hunk of its own.
- The three cross-file plants in `dash` edit unchanged lines in files the source commit did not touch, so they sit far from every source hunk. The `flight-rules` plant sits inside code the pull request moves into a new file, so it has no hunk of its own and the six-line distance from the source commit's edits does not apply. It is found by comparing the new file with the code removed from the old one.
- No plant breaks a test or adds a typecheck error in its source repository. The `dash` cases ran the tests of the touched directories against Postgres 18, and `dash-personal-note-without-account-list-untested` ran the web `src/lib/connections` tests. The `flight-rules` cases ran the whole suite, except that `src/__tests__/dist.smoke.test.ts` needs a built `dist/` and fails at that commit with or without the plant. The `preflight` case ran the whole suite. The `dash` typecheck reports two unrelated `@opentelemetry/otlp-transformer` resolution errors at the commits of `dash-summary-retention-boundary-tests-missing` and `dash-awaiting-read-comparison-untested`, with or without the plant.
- `dash-waiting-heartbeat-keeps-stopped-item` leaves `HeartbeatResumedRule`'s doc comment, which says a heartbeat from any row resolves the item, so it reads as a contradiction inside one hunk.
- `flight-rules-moved-gate-drops-start-line` has a body that mentions charter mandates M-23 and M-16. They concern the file split, not the plant.
- The `preflight` case records the license from `package.json`, because that commit predates preflight's LICENSE file.
