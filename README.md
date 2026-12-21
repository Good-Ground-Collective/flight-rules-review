# flight-rules review

A GitHub Action that reviews pull requests with Claude Code against the
[flight-rules](https://github.com/Good-Ground-Collective/flight-rules) review method, charters and findings contract.
It runs only the strictest profile:

- **Always comprehensive.** Every Tier A charter violation is reported as its own blocking inline finding. Every Tier B judgement, holistic concern and optional improvement is reported too, each labelled with its Conventional Comments label, type (`fix`, `clarify`, `decide`), severity and blocking status.
- **Full coverage or INCOMPLETE.** The reviewer must account for every Tier A mandate of every charter that applies to the changed files. No linter runs on PR-head code, so each mandate is checked by reading the code. A gap in coverage, an unreadable state, a verifier error, unverifiable evidence behind an `updated_finding` or decision, or a failed write ends the pass INCOMPLETE. It is never treated as a pass.
- **Blocking means blocked.** Blocking findings are submitted as a `REQUEST_CHANGES` review. When nothing blocking is left open, the change request is dismissed. With `approve: true`, it is replaced by an approval instead, but only when every other check on the head has already passed. The step fails on any outcome other than APPROVED, so a ruleset can require it.
- **Evidence-checked memory.** Findings keep stable IDs across pushes. Each pass reconciles earlier findings against new commits and replies. Only a transition backed by evidence the action has checked against GitHub can close a finding. Each evidence reference is checked on its own. A closing transition (`resolved`, or a `withdrawn` that isn't dismissed) keeps its verified references, and the summary lists the unverifiable ones under "Reconciliation notes". When none verifies, the finding stays open with a note, so a blocking finding leaves the pass at CHANGES_NEEDED rather than INCOMPLETE. Only an authorized human can answer a `decide`.

Claude authenticates with a **Claude Code OAuth token**. A GitHub App you own posts the review.

## How it works

```
gather (node)          Claude Code (read-only)            post (node)
─────────────          ───────────────────────            ───────────
PR, diff, threads  →   flight-rules method + charters  →  validate full contract
trusted repo rules     + contract + prior records         check evidence & authority (flight-rules planner)
recovered findings     returns one JSON review object     publish findings, replies, summary + state
                       (no GitHub writes, no edits)       REQUEST_CHANGES / dismiss / approve, exit code
```

- **Gather.** Loads the PR, its diff (merge-base to head, so a stacked PR is reviewed only for its own changes), review threads and earlier finding records. It also snapshots the head's check runs and commit statuses (excluding the review's own jobs), so the reviewer can cite a passed check run as evidence. Repository rules (`CODE-REVIEW.md`, `AGENTS.md`, `CLAUDE.md`, `CODEOWNERS`) are read from the default branch's commit, never from the PR head.
- **Review.** [`anthropics/claude-code-action`](https://github.com/anthropics/claude-code-action) runs Claude with only Read, Glob and Grep: no shell at all. Git history the reviewer needs (the diff, the PR's commits, recent history of changed files) is precomputed into context files. The flight-rules transport schema is enforced as structured output and extended so `extensions.flight_rules` (charter coverage) is required. With `require-file-coverage` on, the reviewer is also asked for `coverage.files`, one entry per changed file, and post ends the pass INCOMPLETE when a changed file is missing or listed twice.
- **Lens passes (optional).** With `ensemble-lenses` set, up to three further review sessions run one after another after the primary pass, each through one lens (`correctness`, `design` or `testing`) with the same read-only tools and schema. Post merges every pass into one review before the evidence checks. See [Lens passes](#lens-passes).
- **Defer.** On a later pass the reviewer may raise findings about code that was already in the PR at the last reviewed head. In post, each new finding whose lines were all unchanged since that head and whose severity ranks below `late-finding-threshold` (default `critical`) is deferred: it is never posted, never becomes a record and never counts toward the outcome. PR-wide findings always post, and with no trusted last reviewed head every finding posts. If deferral removes every blocking finding, a claimed `CHANGES_NEEDED` or `ESCALATE` is treated as `APPROVED` so the outcome comes from what remains. After publishing, deferred findings are merged, by fingerprint, into one `potential-follow-up-issue` comment on the PR, which is written only when its content changes. A rerun at the same head has no changed lines, so it defers every new finding below the threshold. The reviewer is not shown that comment.
- **Post.** Validates the result with `reviewContract.parse`, then plans transitions with the flight-rules `EvidenceReviewPlanner` and `GitHubReviewVerifier`. It persists records in contract order and computes the outcome. The model's proposed outcome is never trusted on its own.

The flight-rules library and its docs are bundled into `dist/`, so callers need no package-registry access.

## Setup

1. **Create the GitHub App.** It needs these repository permissions and no webhook:

   | Permission | Access |
   | --- | --- |
   | Pull requests | Read and write |
   | Issues | Read and write (the summary is a PR conversation comment) |
   | Contents | Read |
   | Checks, Commit statuses | Read (CI evidence for the reviewer, evidence verification, the approval gate) |
   | Metadata | Read |

   [`docs/github-app-manifest.json`](docs/github-app-manifest.json) has these settings for the manifest flow. Install the App on the repositories it should review.
2. **Generate a Claude OAuth token** with `claude setup-token`.
3. **Add the credentials** to the repository or organization:
   - secret `CLAUDE_CODE_OAUTH_TOKEN`
   - variable `FLIGHT_RULES_REVIEW_APP_ID` (the numeric App ID, passed as `app-id`; or pass the Client ID as `client-id`)
   - secret `FLIGHT_RULES_REVIEW_PRIVATE_KEY`
4. **Add the workflow.** Copy [`examples/flight-rules-review.yml`](examples/flight-rules-review.yml) to `.github/workflows/`. It reviews same-repository, non-draft PRs on every push. To review again after answering a question or a decision, re-run the PR's latest review run: it fetches fresh threads and updates the PR's `review` check. The action also accepts `issue_comment` events, refusing commenters without write access and fork PRs. A comment-triggered run doesn't update the PR head's check, though, and a workflow can't verify fork origin for comment events itself, so the example leaves comments out.
5. **Optional: gate merges.** Require the `review` status check in a ruleset.

The review runs alongside CI rather than after it, so CI is often still pending when the reviewer looks. The reviewer treats a pending check as unknown, writes `resolved_when` for code findings in terms of the code rather than CI results, and leaves pass/fail to your required checks. Require your CI checks in the same ruleset; the review doesn't need re-running when CI finishes.

## Inputs

| Input | Default | Description |
| --- | --- | --- |
| `claude-code-oauth-token` | required | Claude Code OAuth token. |
| `client-id` (or `app-id`), `app-private-key` | required | The posting GitHub App. `client-id` is preferred; `app-id` still works but is deprecated upstream. |
| `pr-number` | from the event | PR to review. |
| `model` | `claude-opus-5-5` | Reviewer model. |
| `max-turns` | `100` | Reviewer turn budget. |
| `review-context-path` | `CODE-REVIEW.md` | Repository review rules, read from the default branch. |
| `decision-owners` | empty | Who may answer `decide` findings. Either a JSON object mapping roles to logins (`{"security owner":["alice"]}`) or a comma-separated login list for every role. Mapped owners may decide on their own PRs. If empty, any human writer who is not the PR author can decide. |
| `require-decision-mapping` | `false` | Keep decisions open unless their owner role is mapped. |
| `request-changes` | `true` | Submit blocking findings as `REQUEST_CHANGES` and dismiss that review once nothing blocking is left. |
| `approve` | `false` | Approve, instead of only dismissing, when nothing blocking is left and every other check and status on the head has passed. While CI is pending or failing, the review only dismisses. |
| `fail-on` | `not-approved` | `not-approved`, `incomplete` or `never`. |
| `late-finding-threshold` | `critical` | `critical`, `major`, `minor` or `trivial`. On a later pass, new findings on lines the PR already had at the last reviewed head are posted only at or above this severity; the rest go to the follow-up comment. |
| `require-file-coverage` | `false` | Ask the reviewer to account for every changed file in `coverage.files` and require it in the output schema. A changed file that is missing, or listed twice, ends the pass INCOMPLETE, and the summary's coverage fold gains a file table. |
| `ensemble-lenses` | empty | Lens passes to run after the primary pass, in order: a comma list drawn from `correctness`, `design` and `testing`. Empty runs the primary pass alone. Each lens is another full review session, so raise the job's `timeout-minutes`; see [Lens passes](#lens-passes). |
| `lens-model` | empty | Model for every lens pass. Empty uses `model`. |
| `lens-max-turns` | empty | Turn budget for every lens pass. Empty uses `max-turns`. |
| `skip-label` | `skip-review` | PRs with this label are skipped. |
| `max-changed-lines` | `20000` | Larger PRs end INCOMPLETE without a model run. |
| `allowed-bots` | empty | Comma-separated bot logins allowed to trigger a review (the event's actor, such as the app that opens or pushes to the PR), passed to claude-code-action's `allowed_bots`. Empty refuses every bot, so a run a GitHub App triggers ends INCOMPLETE. |
| `dry-run` | `false` | Log GitHub writes instead of making them. |

Output: `outcome` is `APPROVED`, `CHANGES_NEEDED`, `ESCALATE` or `INCOMPLETE`, or empty when the PR was skipped.

## Outcomes

| Outcome | When | Review state | Step |
| --- | --- | --- | --- |
| `APPROVED` | Nothing blocking is open | Change request dismissed (or approved) | passes |
| `CHANGES_NEEDED` | A blocking `fix` or `clarify` is open | `REQUEST_CHANGES` | fails |
| `ESCALATE` | A blocking `decide` is open | `REQUEST_CHANGES` | fails |
| `INCOMPLETE` | The review, recovery, evidence check or publication did not finish | Left as it was | fails |

When Claude refuses the reviewer session because the subscription behind `claude-code-oauth-token` hit a usage limit, the pass ends `INCOMPLETE` and the summary comment says so. It names the limit, gives the reset time in UTC when Claude Code reports one, and links the run so someone can choose **Re-run all jobs** after the reset. Open findings from earlier passes stay as they were.

## Security

- Runs only on same-repository PRs; fork PRs are skipped. A skipped job counts as passing a required check, so pair a required `review` check with restricted fork contributions. Comment-triggered runs require write access.
- The reviewer has no shell, no write tools and no network fetch. PR content is treated as data.
- A summary whose state can't be read is never overwritten. An indexed finding whose marker is lost carries forward in the state, and every pass stays INCOMPLETE until it is repaired.
- PRs above GitHub's 3,000-file listing limit end INCOMPLETE rather than being reviewed partially.
- Earlier finding markers are trusted only when the App authored them.
- Pin the action to a release tag or commit SHA.

## Releases

[semantic-release](https://github.com/semantic-release/semantic-release) cuts every release from `main` after CI passes. It reads the Conventional Commits since the last `vX.Y.Z` tag: `fix`, `perf` and `revert` cut a patch, `feat` a minor, and a breaking change (`type!:` or a `BREAKING CHANGE:` footer) a major. Other types don't release. Each release gets a `vX.Y.Z` tag and a GitHub Release with generated notes. The major tag (`v1`) then moves to the same commit, so `@v1` follows the latest compatible release. Pin `@vX.Y.Z` or a commit SHA if you need it fixed.

## Development

```bash
npm ci          # needs NODE_AUTH_TOKEN with read:packages for @good-ground-collective/flight-rules
npm run check   # typecheck, tests, build, and verify dist/ is committed
```

`dist/` is committed because composite actions run it directly. Rebuild after every source change.

## Evaluation

`dist/eval.mjs` measures how much a review pass misses. It rebuilds each planted-bug case in `eval/datasets/planted-bugs/cases` at its recorded head, gathers the same context the action gathers (from git, with no GitHub client), runs `claude -p` with the action's model, turn budget, schema and Read, Glob and Grep tools, validates the result the way `post` does, and scores it against the planted issues with a Claude judge. Nothing is posted.

```bash
claude --version                 # the Claude Code version the action pins, for comparable numbers
export CLAUDE_CODE_OAUTH_TOKEN=… # or be signed in to Claude Code
npm run build
EVAL_CASE_LIMIT=2 node dist/eval.mjs
```

It writes `eval-report.json` (saved after every case and marked truncated with the stop reason `interrupted` until the run ends, so a run that is cancelled or times out leaves a partial report), `judgements.jsonl` (the judge verdicts of every scored run, with its case and repeat, the full issue and finding, the judge model and the judge-prompt hash; a run invalidated by a judge failure leaves no verdicts, so the judge-agreement sample never draws from one) and, per run, the context directory and one transcript per review pass (`primary.json`, then `lens-1.json` and so on) under `eval/out/` (ignored by git). The report holds each run's score, an aggregate and a recall noise floor per dataset, the count of invalid runs, and the model, judge model, prompt hashes, Claude Code version and commit the run used. The oracle and empty reviewers run no model, so the report has no model for them. In the run mode, `dist/eval.mjs` exits 1 when every run it made is invalid, for example when the judge never answers.

- **Invalid runs.** A result that does not parse, fails strict mode, is missing, or was refused for usage is reported as invalid, counted and left out of every aggregate. It is never scored as an empty review.
- **Noise floor.** Recall is taken once per repeat and summarised as mean, sd, min and max, with the mean per-case sd. In a run that stopped early, a repeat with fewer runs than the fullest repeat is left out; a run that stopped during its only repeat keeps it. Run with `EVAL_REPEATS=3` or more, and adopt a change only when it beats that spread. Compare only reports with the same judge model and judge prompt hash.
- **Reference reviewers.** `EVAL_REVIEWER=oracle` reports every planted issue and `EVAL_REVIEWER=empty` reports nothing. They need no review session and bound the scores a real review can get. The oracle still calls the judge.
- **Cost.** `EVAL_COST_CAP_USD` stops the run once the sessions and judge calls so far have cost that much, and marks the report truncated. The total adds the `total_cost_usd` of every session that reached a result message, valid or not, and of every judge call. A session or judge call that timed out or ended with no result message reports no cost, so it is not counted and the true total can be higher. A valid run whose result message reports no cost or no duration is recorded as unknown, not as zero, and is left out of the cost or duration aggregate. A Claude usage limit also stops the run, and `dist/eval.mjs` then exits 1 after writing the report.

| Variable | Default | Meaning |
| --- | --- | --- |
| `EVAL_MODE` | `run` | `run` reviews cases, `plan` lists the shards of a sharded run, `aggregate` merges shard reports; `sample`, `label`, `agree` and `rejudge` check the judge against human labels |
| `EVAL_REVIEWER` | `claude` | `claude`, `oracle` or `empty` |
| `EVAL_DATASET` | `planted-bugs` | Folder under `eval/datasets` whose `cases/` are reviewed |
| `EVAL_CASES_DIR` | `eval/datasets/<dataset>/cases` | Folder with one subfolder per case; overrides `EVAL_DATASET` |
| `EVAL_CASE_IDS` | all | Comma-separated case ids to review, in that order; how a shard owns its chunk, and how `plan` is restricted to a subset (an id that is not a case fails the plan) |
| `EVAL_BASELINE_PATH` | unset | `aggregate`: a recorded `metrics.json` to compare the run's recall with, on the same case ids |
| `EVAL_CASE_LIMIT` | all | Review only the first N cases by id (at most 500); `0` means all |
| `EVAL_REPEATS` | `1` | Reviews per case (at most 10) |
| `EVAL_REPEAT_INDEX` | unset | Run only this zero-based repeat, for matrix jobs |
| `EVAL_MODEL` | `claude-opus-5-5` | Reviewer model |
| `EVAL_MAX_TURNS` | `100` | Reviewer turn budget |
| `EVAL_JUDGE_MODEL` | `claude-sonnet-5-5` | Judge model |
| `EVAL_LINE_WINDOW` | `3` | How far from an issue a finding may anchor and still be judged |
| `EVAL_SESSION_TIMEOUT_SECONDS` | `1800` | Wall-clock limit per review; the session is interrupted with SIGINT and killed if it has not exited 10 seconds later |
| `EVAL_COST_CAP_USD` | none | Cumulative cost cap (sessions that report no cost are not counted) |
| `EVAL_REQUIRE_FILE_COVERAGE` | `false` | `true` makes each review ask for and enforce file coverage the way the action's `require-file-coverage` input does; a changed file that is missing or listed twice makes the run invalid |
| `EVAL_PASSES` | from `EVAL_ENSEMBLE_LENSES` | Reviews per case in all (1 to 4): the primary pass, then the first passes-1 lenses in the order `correctness`, `design`, `testing`. When `EVAL_ENSEMBLE_LENSES` is also set, the two must agree |
| `EVAL_ENSEMBLE_LENSES` | empty | The lens passes that follow the primary pass, in order, as the action's `ensemble-lenses` input names them; the same prompts and merge run, and cost and duration are summed over the passes |
| `EVAL_LENS_MODEL` | `EVAL_MODEL` | Model of every lens pass |
| `EVAL_LENS_MAX_TURNS` | `EVAL_MAX_TURNS` | Turn budget of every lens pass |
| `EVAL_JUDGEMENTS_PATH` | `eval/out/judgements.jsonl` | `sample`: the judgements a run recorded |
| `EVAL_LABELS_PATH` | `eval/labels/judge-pairs.v1.jsonl` | The pairs a human labels (no verdicts) |
| `EVAL_VERDICTS_PATH` | `eval/labels/judge-verdicts.v1.jsonl` | `sample` writes and `agree` reads the judge's verdict for each pair |
| `EVAL_AGREEMENT_PATH` | `eval/results/judge-agreement.json` | `agree`: where the result is written |
| `EVAL_REJUDGE_PATH` | `eval/results/judge-rejudge.json` | `rejudge`: where the result is written |
| `EVAL_SAMPLE_SEED` | `1` | `sample`: seeds the draw |
| `EVAL_SAMPLE_SIZE` | `40` | `sample`: pairs drawn, half judged same and half judged different |
| `EVAL_MIN_HARD_PAIRS` | `8` | `sample`: the fewest hard pairs |
| `EVAL_AGREEMENT_THRESHOLD` | `0.9` | `agree` and `rejudge` exit 1 below this raw agreement |
| `EVAL_REJUDGE_REPEATS` | `2` | `rejudge`: judgements per pair, to measure self-flips |
| `EVAL_MAX_PARALLEL` | `1` | `plan`: shard jobs that run at once (at most 4) |
| `EVAL_SHARD_MAX_RUNS` | `10` | `plan`: the most case reviews one shard performs; a longer repeat is split into chunks |
| `EVAL_EXPECTED_SHARDS` | unset | `aggregate`: how many shard reports the plan produced |
| `EVAL_SHARDS_DIR` | `eval/shards` | `aggregate`: where the shard reports were downloaded |
| `EVAL_OUT_DIR` | `eval/out` | Where output is written |
| `EVAL_CACHE_DIR` | `<tmp>/flight-rules-review-eval` | Cloned source repositories and case worktrees |
| `EVAL_CLAUDE_BIN` | `claude` | The Claude Code executable |
| `EVAL_CONTEXT_PATH` | `CODE-REVIEW.md` | The repository's own review rules file, read at each case's base |
| `EVAL_MAX_CHANGED_LINES` | `20000` | A case whose recorded change touches more lines is reported as an invalid run instead of being reviewed |
| `KIT_HOME` | `dist` | Folder holding `prompts/` and `flight-rules/` |
| `PATH` | inherited | Read only to hand to the `commit-tree` that rebuilds each case's head, so it finds its helpers; every other child process inherits it as usual |
| `HOME` | inherited | Read only to hand to the `commit-tree` that rebuilds each case's head, so it finds its configuration; every other child process inherits it as usual. The commit encoding is pinned so the configuration cannot change a head |

### Running it in GitHub Actions

`.github/workflows/eval.yml` runs the evaluation on manual dispatch (Actions, then "flight-rules eval", then "Run workflow") or from other workflows in this repository with `workflow_call`. It uses the organisation's `CLAUDE_CODE_OAUTH_TOKEN` secret and never sets `ANTHROPIC_API_KEY`, which would take precedence over the token. A workflow can be dispatched only once it is on the default branch.

```bash
gh workflow run eval.yml -f reviewer=oracle -f case-limit=2
gh workflow run eval.yml -f repeats=5 -f max-cost-usd=200
```

| Input | Default | Meaning |
| --- | --- | --- |
| `model` | the action's default model | Reviewer model |
| `repeats` | `1` | Reviews per case (1 to 10); the noise floor needs 3 or more |
| `case-limit` | `0` | First N cases by id; `0` is every case |
| `passes` | from `ensemble-lenses` | Reviews per case in all (1 to 4): the primary pass, then the first passes-1 lenses in the order `correctness`, `design`, `testing`. When `ensemble-lenses` is also set, the two must agree |
| `ensemble-lenses` | none | Comma list drawn from `correctness`, `design` and `testing`; the lens passes that follow the primary pass |
| `lens-model` | the reviewer model | Model of every lens pass |
| `lens-max-turns` | the reviewer turn budget | Turn budget of every lens pass |
| `reviewer` | `claude` | `claude`, `oracle` or `empty` |
| `judge-model` | the eval default | Judge model |
| `max-cost-usd` | none | Cost cap for the whole run, split evenly across the shards, each stopping at its share |
| `max-parallel` | `1` | Shards that run at once (1 to 4) |
| `dataset` | `planted-bugs` | Folder under `eval/datasets` to review |
| `require-file-coverage` | `false` | `true` or `false`; reviews ask for and enforce file coverage, so coverage on and off can be compared |
| `case-ids` | every case | Comma-separated case ids to review instead of every case; each must exist in the dataset |
| `baseline` | none | A recorded `metrics.json` to compare against, such as `eval/results/baseline-planted-bugs-v1.json` |

Three jobs run in order:

- **plan** runs `EVAL_MODE=plan`, which validates the inputs and writes the shard matrix: one shard per repeat, and a repeat with more than `EVAL_SHARD_MAX_RUNS` cases split into the fewest even chunks, so no job nears GitHub's six-hour limit. With lens passes a shard's case count shrinks by the number of passes each case gets, so a shard still performs at most `EVAL_SHARD_MAX_RUNS` sessions. It fails past 256 shards.
- **shard** installs the Claude Code version that the `claude-code-action` pin in `action.yml` installs (read from that action's `base-action/action.yml` at run time, so the two cannot drift), reviews its chunk of cases and uploads `eval-shard-<index>` with the report and `judgements.jsonl`, even when the shard failed or reached its job timeout, in which case the report holds the cases finished so far and is marked interrupted. Shards run at most `max-parallel` at a time so the subscription behind the token is not drained. A shard that reaches a Claude usage limit stops without scoring, writes its partial report and fails; the shards that follow also stop at their first review.
- **aggregate** runs `EVAL_MODE=aggregate`: it merges the shard reports, recomputes each dataset's aggregate and noise floor with the same scorer and noise floor a single run uses (datasets are never blended), and writes `metrics.json` and `summary.md` to the `eval-metrics` artifact, kept 30 days, and the summary table to the run's step summary. The table shows, per dataset, recall mean ± sd across repeats, union recall, precision, estimated cost, mean duration and valid and invalid runs, then the model, judge model and prompt hashes. It refuses to merge shards that ran with a different model, judge, prompt, Claude Code version, file-coverage setting, lens passes or commit.

#### Comparing with a baseline

With the `baseline` input (`EVAL_BASELINE_PATH` for `dist/eval.mjs`; this runner is configured through `EVAL_*` variables, so there is no `--baseline` flag), the aggregate job sets the run's recall beside the baseline's per-case means, on the case ids the run selected, and appends a "Recall against the baseline" section to the step summary and `summary.md`. The section holds one row per dataset (the delta, signed, next to the baseline's sd across its repeats), a per-case table, and the cases left out because they had no valid scored run or are not in the baseline; a `::notice::` annotation repeats the headline per dataset. The baseline sd is that of the whole dataset across the baseline's repeats, not of the subset.

If the baseline's judge model or judge prompt sha256 differs from the run's, the baseline lacks the dataset, or no case is scored in both, the comparison is refused: the section and a `::warning::` give the reason and no number is reported. A refusal does not fail the job. A baseline file that is missing or is not a metrics file does.

#### Prompt-change check

`.github/workflows/prompt-eval.yml` runs on pull requests from this repository that change `prompts/**` other than `prompts/judge.md` (drafts are skipped; it re-runs on `ready_for_review`, and a new push cancels the previous run). It calls `eval.yml` with the cases listed in `eval/subsets/prompt-check.json` (one per planted bug class, including `flight-rules-stage-deleted-paths-missing-test`), `repeats` 1 and the `eval/results/baseline-planted-bugs-v1.json` baseline, with the organisation's `CLAUDE_CODE_OAUTH_TOKEN` passed explicitly, so it spends reviewer and judge usage on every such push. The result is in the run's step summary. It informs and never gates: do not make it a required check (a path-skipped required check stays Pending and blocks merge), and it posts no pull request comment. One repeat is noisy, so read a delta against the baseline sd and decide whether to adopt a prompt change from a full dispatched run with 3 or more repeats.

A run that stopped early is never silent. The merged report is marked truncated with the reason, the summary opens with a notice, an annotation is raised, and the aggregate job fails when a usage limit stopped a shard, a shard was interrupted (for example by its job timeout) or a planned shard uploaded no report. A cost cap you set only marks the report truncated. Runs of one workflow queue per ref rather than cancel one another.

The runner uses the CLI rather than `claude-code-action`'s Agent SDK, so its numbers approximate CI and are not byte-identical to it. For the reviewer, only project and local Claude settings are read, so your own settings and memory do not leak in. The judge runs from an empty temporary directory, so it reads no repository settings or `CLAUDE.md` file either.

### Checking the judge against human labels

Every recall number depends on the judge, so the judge must agree with a human before any result counts. The subcommands below are `EVAL_MODE` values of `dist/eval.mjs`, configured through the `EVAL_*` variables like the rest of the evaluation, not through command-line flags.

```bash
EVAL_MODE=sample node dist/eval.mjs          # draw the pairs to label
EVAL_MODE=label  node dist/eval.mjs          # answer them, one line each on standard input
EVAL_MODE=agree  node dist/eval.mjs          # measure agreement, exit 1 below 0.90
EVAL_MODE=rejudge node dist/eval.mjs         # re-run the current judge on the labelled pairs
```

1. **Sample.** `sample` reads `judgements.jsonl` from a run and draws a seeded sample of distinct pairs, about half judged same and half judged different, with every case represented and at least `EVAL_MIN_HARD_PAIRS` hard pairs: same path, within the line window, judged a different defect. Agreement is measured only on candidate pairs, the ones that passed the scorer's path and line-window prefilter, so misses caused by that prefilter do not show up here. The pairs go to `eval/labels/judge-pairs.v1.jsonl` as `{ pair_id, dataset, case_id, issue, finding, human_same, human_note }` with `human_same` null. The judge's verdicts go to a sidecar, `eval/labels/judge-verdicts.v1.jsonl`, so labelling stays blind; do not open it before you finish. `sample` refuses, before writing anything: to overwrite an existing labels file (`LabelsAlreadyExistError`); judgements from more than one judge model or prompt, which a run after changing `EVAL_JUDGE_MODEL` or `prompts/judge.md` leaves in the appended file (`MixedJudgesError`); an `EVAL_MIN_HARD_PAIRS` above half of `EVAL_SAMPLE_SIZE`, rounded up, because hard pairs are judged different and must fit in the different half; fewer distinct pairs than `EVAL_SAMPLE_SIZE` (`NotEnoughPairsError`); fewer hard pairs than `EVAL_MIN_HARD_PAIRS` (`NotEnoughHardPairsError`); a sample too small to hold one pair from every case (`SampleTooSmallError`); and hard pairs that sit in so few cases that they leave no room for one pair from each other case (`HardPairsCrowdOutCasesError`).
2. **Label.** `label` shows each unlabelled pair with the planted issue and the finding side by side and reads one answer per line: `y` (same defect), `n` (different) or `skip`, optionally followed by a note, as in `n only renames the helper`. It saves after every answer, so you can stop with Ctrl-D and run it again; skipped pairs come back. Answers can be piped in, for example `printf 'y\nn\nskip\n' | EVAL_MODE=label node dist/eval.mjs`.
3. **Agree.** `agree` joins the labels with the sidecar and reports raw agreement, Cohen's kappa, the confusion matrix (human by judge) and the list of disagreements, and writes `eval/results/judge-agreement.json` with the judge model and the sha256 of the judge prompt. It exits 1 when raw agreement is below `EVAL_AGREEMENT_THRESHOLD` and fails, naming the pairs, while any pair is unlabelled. It refuses verdicts from more than one judge model or prompt. With 40 pairs, 0.90 allows at most 4 disagreements and the confidence interval is wide, which is why kappa is reported beside it. Kappa is undefined, and written as `null`, when chance alone explains complete agreement: the human and the judge each gave every pair the same answer.
4. **Rejudge.** The labelled file is also a regression fixture: after `prompts/judge.md` or the judge model changes, `rejudge` runs the current `EVAL_JUDGE_MODEL` and prompt on every labelled pair `EVAL_REJUDGE_REPEATS` times and writes `eval/results/judge-rejudge.json`. Agreement is measured on each pair's first verdict. Because `claude -p` has no temperature control, it also reports the self-flip rate, the share of pairs whose repeats did not all get the same verdict. It exits 1 below the threshold. A judge failure or usage limit raises its named error and writes nothing.

### Results

Recorded on `planted-bugs-v1` (30 cases) with reviewer `claude-opus-5-5`, judge `claude-sonnet-5-5` and judge prompt `76c9d3e6`. Results from a different judge model or prompt are not comparable.

| Check | Result | File |
| --- | --- | --- |
| Oracle reviewer | recall 1.00 on all 30 cases | `eval/results/oracle-empty.json` |
| Empty reviewer | recall 0.00 on all 30 cases | `eval/results/oracle-empty.json` |
| Judge agreement with blind human labels | 40/40 pairs (kappa 1.00) | `eval/results/judge-agreement.json` |
| Baseline recall, 5 repeats | mean 0.987, sd 0.018 across repeats (min 0.967, max 1.000) | `eval/results/baseline-planted-bugs-v1.json` |
| Baseline union recall | 1.00 | `eval/results/baseline-planted-bugs-v1.json` |
| Baseline cost | about $0.87 per review (estimate from `total_cost_usd`; $131 for 150 reviews) | `eval/results/baseline-planted-bugs-v1.json` |
| Earlier baseline, scored before `also_at` | mean 0.973, sd 0.015 across repeats | `eval/results/baseline-planted-bugs-v1.json` at `10bb909` |

Both baselines were recorded in Actions at `15fce16`, after missing-test cases gained `also_at` anchors (#110) and flight-rules moved to 3.21.0, whose bundled review docs also changed the reviewer prompt. The two changes are measured together. Two cases were missed once each: `dash-needs-you-session-unique-index-migration` and `dash-push-subscription-drop-recreate-migration`. `flight-rules-stage-deleted-paths-missing-test`, which the earlier baseline missed in 4 of 5 repeats, was found in every repeat: its findings anchored at the test file, which the scorer now accepts.

`planted-bugs-hard-v1` (10 cases), same reviewer, judge and commit:

| Check | Result | File |
| --- | --- | --- |
| Baseline recall, 5 repeats | mean 0.84, sd 0.11 across repeats (min 0.70, max 1.00) | `eval/results/baseline-planted-bugs-hard-v1.json` |
| Baseline union recall | 1.00 | `eval/results/baseline-planted-bugs-hard-v1.json` |
| Baseline cost | about $1.06 per review ($53 for 50 reviews) | `eval/results/baseline-planted-bugs-hard-v1.json` |

v1 has little headroom left; the hard dataset has some. Every hard case was found at least once, so its misses are inconsistency, not blind spots. They sit in four missing-test cases: `dash-personal-note-without-account-list-untested` (found in 2 of 5 runs), `dash-summary-retention-boundary-tests-missing` and `preflight-service-shape-indirect-return-untested` (3 of 5), and `dash-awaiting-read-comparison-untested` (4 of 5). A prompt change that makes missing-test findings reliable would show there.

In the earlier v1 baseline, only `flight-rules-stage-deleted-paths-missing-test` was missed, in 4 of 5 repeats. Of the 40 labelled pairs, 12 were judged different and 11 of those came from that one case, so agreement tests the judge's matches more than its rejection of near misses. Each baseline file records how its runs were made in its top-level `run` object, which holds `actions_run_url` and `note`. This is separate from the `run` repeat index on each case.

`oracle-empty.json` records `run_url` and `date` for each reviewer. `judge-agreement.json` records its provenance under `source`.

### File coverage

`require-file-coverage` (and `EVAL_REQUIRE_FILE_COVERAGE` for the eval) is off by default, and stays off. Requiring coverage did not improve recall in a 1-repeat screen at `cb0b968`, run locally on 2026-12-03 with `claude-opus-5-5`:

| Dataset | Coverage off | Coverage on |
| --- | --- | --- |
| `planted-bugs-v1` (30 cases) | 0.973 (5 repeats, the earlier baseline) | 0.967 |
| `planted-bugs-hard-v1` (10 cases) | 0.80 (1 repeat, at `ef1bcc6`) | 0.70 |

Both screens were scored before missing-test cases gained `also_at` anchors (#110), so some of the misses they counted were findings at the test file rather than at the untested code. On v1, coverage on missed the same case the earlier baseline misses. On the hard dataset, it missed one more case than coverage off. Cost and duration per review were about the same. Because the screen showed no gain, the full 5-repeat coverage-on run was not made. Revisit the default only if a later prompt change gives coverage a reason to help, and then compare 5-repeat runs with coverage on and off.

A run's report records whether coverage was required (`require_file_coverage`). Shards with different settings are never merged, and the baseline comparison used by the prompt-change check refuses a run whose setting differs from its baseline, because that check measures a prompt change, not the coverage setting.

### Lens passes

`ensemble-lenses` (and `EVAL_ENSEMBLE_LENSES` for the eval) is empty by default, which runs the primary pass alone, and stays empty. All three lenses showed no recall gain in a 1-repeat screen over `planted-bugs-hard-v1` at `e661fd7`, run locally on 2026-12-03 with `claude-opus-5-5` for every pass:

| | Lenses off (at `ef1bcc6`) | `correctness,design,testing` |
| --- | --- | --- |
| Recall (10 cases) | 0.80 | 0.80 |
| Notional cost per case | $1.20 | $3.50 |
| Duration per case | 2.2 min | 5.8 min |

Every case scored the same with and without lenses, so both runs missed the same two missing-test cases. This screen was also scored before `also_at` anchors (#110); the hard dataset's re-baseline (0.84 over 5 repeats) is the figure a future lens screen should beat. `planted-bugs-v1` was not screened: its union recall is already 1.00, so it cannot show a gain. Because the screen showed no gain at about three times the cost, the full 5-repeat lens-on run was not made, and the planned verifier pass (#69) was dropped. The lens passes remain available behind the input. Revisit the default only after a lens prompt change, and then compare 5-repeat runs with lenses on and off.

How the passes run:

- Gather writes `pass-plan.json` (one entry per pass: `id`, `role`, `lens`, `promptFile`, `model`, `maxTurns`) and a prompt for each pass. The primary pass keeps `prompts/reviewer.md`. A lens pass is `prompts/lens.md` plus the lens's addendum from `prompts/lenses/`, drawn from the holistic lenses of the flight-rules review method, and it returns the same strict structured output.
- `action.yml` has three fixed lens slots after the primary step, each running only when gather filled it and the primary step succeeded, so a primary failure or usage limit spends no lens sessions. Composite actions cannot loop or run steps in parallel, so the passes run one after another and the job takes about (1 + lenses) times as long as a single pass. Raise `timeout-minutes` in the calling workflow to match: the example workflow's 45 minutes suits a single pass.
- `claude-code-action` writes every session's transcript to the same `claude-execution-output.json` under `RUNNER_TEMP`, and reports that path even when the current session wrote nothing, so a step after each Claude step moves the transcript to `transcripts/<pass>.json`. Moving rather than copying keeps a pass that wrote nothing from picking up the previous pass's file.
- Post reads every transcript and merges the reviews with the flight-rules `ReviewEnsemble.merge`, with the primary pass leading, before the strict, coverage, late-finding and evidence checks run on the merged review. A finding two lenses both report is kept once, at the higher severity, and blocking if either copy blocks. Mandate coverage and file coverage are unioned. The summary shows the lens count and a folded merge trace.
- The pass ends INCOMPLETE when a lens has no usable transcript, a lens or the primary pass stopped at a Claude usage limit, or the merge rejects the reviews; the summary names the lens.

A run's report records its lens passes (`ensemble_lenses`, in order). When there are any, it also records the model and turn budget they ran with (`lens_model`, `lens_max_turns`, resolved against the reviewer's), the sha256 of the shared lens template `prompts/lens.md` (`lens_template_sha256`) and the sha256 of each lens addendum in `prompts/lenses/` (`lens_prompt_sha256`). Shards that differ in any of these are never merged. The baseline comparison used by the prompt-change check refuses a run that differs from its baseline in any of them, because that check measures a prompt change, not the ensemble. A baseline recorded before the lens prompt hashes existed is held only to its lens passes, model and turns.

## License

MIT
