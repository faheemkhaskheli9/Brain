# R0 evidence reproducibility audit — 2026-12-16

Status: R0 complete on 2026-12-23 (see [R0 completion](#r0-completion--2026-12-23)); not promotion. The text below up to that section is the original 2026-12-16 partial audit. Main inspected at 0739f5fca1e73e97db425d893d000283bd8e07d7; pending PR #219 head d4947739f92831f432f8e28e6c719659e4d8679e and draft #221 head 628e528e46003122ed049573c206be0c399c471c. The v1.4 amendment holds experimental R1–R4 pending protocol repair and integration. No new learner training, sealed evaluation or scientific claim.

## Plan and adversarial review

Compare existing rerun evidence to committed records, without changing the learner. Alternatives: merge immediately (rejected: full code/review and v1.3 reproduction incomplete); run new credit experiments (rejected: R0 dependency); audit existing independent CI execution against historical records (selected, no added training cost). Require all rows including failures, same config and budgets, exact analysis, and verified source ancestry. Allow only run-specific metadata differences; do not confuse digest equality with correctness or scientific success.

## Executed checks

- GitHub Actions runs [46516682971](https://github.com/faheemkhaskheli9/Brain/actions/runs/46516682971) and [46516682938](https://github.com/faheemkhaskheli9/Brain/actions/runs/46516682938) both succeeded. The two ZIP SHA-256 digests match GitHub artifact metadata: artifact 15425803139, 1e799dd67305c46f729f0993eabb014d13241f2c35de2f148788a5f73ed04f72; artifact 15425624264, 7d92ff64776050293e8f22796600861c812e057b600011a4c15482dd0eafc393. Both expire 2026-12-30.
- Their internal source ae548c422ce77e0bd4f8e181297ce82b23b549b6 is the GitHub-generated merge of exactly main 0739f5f and PR #219 head d494773. The apparent provenance discrepancy is resolved.
- Compared the original committed JSON under research/results with the downloaded reruns. Canonical JSON sorted recursively by object keys; retained config, budgets, metrics, baseline, and every ordered run except wall-clock seconds. Analysis retained all fields except sourceCommit. The remote and local SHA-256 implementations agreed (remote SHA-256 tested on abc).
- Matched-step: 300 rows, including 24 dev errors and three eval errors; scientific projection digest c4cc2e4a90de205972e7fd6622e208e7160d186c4ec1e02964e78dd0d26fecb9; analysis digest 20cf40397ae34690f7ea28066167bfaa232726cefbbeacf3106969c0ad8a36bd.
- Own-step: 375 rows including 82 own-selection and ten wide-selection errors; projection digest 2ba8b3ae4b55534ab6dd629669a4799f97bc192e37481f755f8303026d7c9f3a; analysis digest bff8e9a90329a99df69433a4d1edbbfb7457ed69b65960021324946e88d4feb6.
- Original archived raw/analysis Git blobs: e667474f82559c34653c00b53444452ee6793b3b, 6bf7d01d638256eff74b17b0f8a23447e67cdb4b, c35dc51c1959634ed8d5afd3aa829fee2ba74d5b, 9135cc6b0d79361e8f0edff88f51202c6b16886c. Present on main and merge snapshot; no need to duplicate megabytes of numerical evidence.
- Additional schema, experiment, command prefix and runtime/world metadata were checked separately and agreed. The new audit helper retains those fields in its digest and normalizes only the trailing output path, source commit, creation date and row timing (analysis only sourceCommit).

## Reusable implementation

`node research/audit_result_rerun.mjs REFERENCE.json RERUN.json` exits 0 on matching scientific content, 1 on mismatch, 2 on error. It prints both source identifiers; provenance, schema validity and analyzer correctness still require separate verification. `node research/test_audit_result_rerun.mjs` passed 16 assertions locally on Node v22.16.0. Mutations cover score changes, dropped failure, changed failure reason, config/budget, extra command flag, runtime, run order, empty input/metrics, unknown schema and analysis changes. Local clone failed DNS; full repository test/lint/index and actual fresh learner reproduction not performed. Ruff not installed locally. No existing learner or evidence file modified.

## Decision and next acceptance gate

The two earlier protocols have exact numerical rerun parity (675 rows); this is not independent fresh training in this session, and not the v1.3 curriculum gate. Preserve negative findings and M0 HOLD. R0 remains incomplete: inspect/integrate #219 under normal checks, reproduce v1.3 gate and #208 legacy replay, pin exact code/toolchain/seed manifests. Then implement amended R1 critic-only diagnostic with explicit behavior probabilities and boundary resets under the v1.4 plan; no downstream M1–M8 or sealed access. Link this supplemental review into the append-only ledger when #219/#221 are integrated, avoiding simultaneous competing round numbers. Related #112/#131/#154, #120/#136.

## R0 completion — 2026-12-23

Fresh local reruns of the three remaining historical experiments, from main c2dd5423e50c4cdf9c661c637479ce2632d6d55f merged into this branch (907e9ace687b37c624fb9668a4bacbc6bb71fc36). Output went to a scratch folder; no archived file was overwritten. No learner, protocol, analyzer or claim changed.

### Integration

- PR #219 merged into main as e5d53882946edbca77a2a9e65763f291537eefb2 with all 9 CI checks green. It was merged by the owner with an admin bypass of the required review: CI passed, but no independent human review happened. PR #221 (v1.4 plan and Round 44 amendment) merged the same way as c2dd5423 with 7/7 checks green.

### Reruns

| Experiment | Archive (commit, runtime) | Rerun | Result |
| --- | --- | --- | --- |
| #208 identical replay, seeds 1–10 | [m0c-identical-replay-10seed-2026-11-18.json](results/m0c-identical-replay-10seed-2026-11-18.json) (e571cd2, node v22.23.4) | node v26.14.0, 82 s | 50/50 rows identical except `seconds`; digest 99b1643830232203a7346786d77c53c0c73b2c4a3f4121a931d85bb548b42caf matches with `--ignore-runtime` |
| v1.3 reward starvation, seeds 101–110 | [m0c-reward-starvation-10seed-2026-11-30.json](results/m0c-reward-starvation-10seed-2026-11-30.json) (b04fd53, node v22.23.5) | node v26.14.0, `--jobs 8`, 17422 s | 3360/3360 rows, config, budgets and metrics identical; re-derived analysis identical apart from `commit`. Digest differs only because the command says `--jobs 8` (archive `--jobs 4`); the tool keeps flags strict on purpose |
| v1.3 curriculum gate, seeds 101–110 | [m0c-curriculum-gate-10seed-2026-11-30.json](results/m0c-curriculum-gate-10seed-2026-11-30.json) (732e2d0, node v22.23.5) | node v26.14.0, `--jobs 4` | 376/440 rows identical. All 64 differing rows are actor-critic baseline rows (32 `ac-absolute`, 32 `ac-relative`); Brain, Q, random and heuristic rows identical |
| Curriculum `ac` arms only | same | node v22.23.5 (`npx node@22.23.5`, `--arms ac-absolute,ac-relative`), 2202 s | 120/120 rows identical to the archive; selected `ac` parameters identical |

The curriculum drift is a toolchain effect: the same code on the archive's Node version reproduces every row, and on Node 26 the actor-critic arms (softmax via `Math.exp` in [rl.mjs](../game/world/rl.mjs)) change. On Node 26 the gate still reads FAIL for `brain-relative` at 0.016, branch D2, and every selected parameter is unchanged; only `ac` baseline means move, by at most about 0.02. The complete 440-row record was not rerun end to end on Node 22; Brain/Q/random/heuristic rows were reproduced on Node 26 and `ac` rows on Node 22.

### Manifest (frozen for R1)

- Source: main c2dd5423e50c4cdf9c661c637479ce2632d6d55f. `game/world/curriculum_protocol.mjs`, `reward_starvation_protocol.mjs`, `rl.mjs` and `brain.js` are byte-identical to 732e2d0.
- Toolchain: Node v22.23.5 is the reference runtime for these records (replay archive v22.23.4); Node v26.14.0 reproduces Brain-arm rows but not `ac` baseline rows. Python 3.12.8 for analyzers. World "brain.js save v5".
- Seeds: replay 1–10; reward starvation and curriculum dev 101–110.
- Archived Git blobs: replay 27a98c6e03594b14455ecfffee9843c4bd444f20; curriculum raw 5633680afa422cd123ccfbbcc9fbe08637114bf3, analysis 3ed60ef5c116b2344cbb9ece4c0a8b0f570df528; reward starvation raw eeb107173d7bac5d2df1066e6a887459e5fe6165, analysis 6c2fc22244f828c01fd5ec570ebb7c40f8b5d510.

### Tool change

`audit_result_rerun.mjs` now normalizes `--out PATH` anywhere in the command (not only at the end) and an absolute script path to its repo-relative form, and accepts an opt-in `--ignore-runtime` that drops only `environment.runtime` and prints both runtimes. 21 assertions pass on Node v26.14.0.

### Decision

R0 is complete with one stated limit: bit-exact reproduction needs Node v22.23.5 for the actor-critic baselines. R1 runs must pin a Node version and record it; comparisons across runtimes must not be read as learner effects. M0 stays open, M1–M8 HOLD, claims.tsv unchanged. Next: R1 causal delayed-credit diagnostic under the v1.4 amendment.
