# planted-bugs-v1

Each folder under `cases/` is one planted-bug case: a `case.json` and the `plant.patch` that recreates its reviewed head from a public source commit. `npm run eval:build -- --all` rebuilds every head and checks it against the recorded `head_sha`.

## Pull request fields

`pull.title` and `pull.body` hold the source pull request's title and its full body, ending with one newline, as the live reviewer would see them. Bodies are not cut at any section. Some keep an `## OTS Materials` section that states the rule a plant breaks, which makes those cases easier; read per-case recall with that in mind.

## Missing-test anchors

A missing-test defect has two legitimate places for a finding: the code that lost its test, and the test file where the test belongs. Every `missing-test` issue therefore names one in `path` and `line` and the other in `also_at`, and the scorer offers the judge a finding near either. Before `also_at`, a reviewer that flagged the missing test on the other file was scored as missing it; this is why `flight-rules-stage-deleted-paths-missing-test`, `dash-records-for-personal-filter-untested` and `preflight-service-shape-indirect-return-untested` looked like perennial misses.

## Known skews

- Seven source commits back two cases each, so those pairs share a title, a body and nearby code.
- Four plants also fail an existing test in their source repository, which makes them easier to catch.
- Five preflight cases record the license from `package.json`, because those commits predate preflight's LICENSE file.
