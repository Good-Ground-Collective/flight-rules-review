# planted-bugs-v1

Each folder under `cases/` is one planted-bug case: a `case.json` and the `plant.patch` that recreates its reviewed head from a public source commit. `npm run eval:build -- --all` rebuilds every head and checks it against the recorded `head_sha`.

## Pull request fields

`pull.title` and `pull.body` hold the source pull request's title and its full body, ending with one newline, as the live reviewer would see them. Bodies are not cut at any section. Some keep an `## OTS Materials` section that states the rule a plant breaks, which makes those cases easier; read per-case recall with that in mind.

## Known skews

- Seven source commits back two cases each, so those pairs share a title, a body and nearby code.
- Four plants also fail an existing test in their source repository, which makes them easier to catch.
- Five preflight cases record the license from `package.json`, because those commits predate preflight's LICENSE file.
