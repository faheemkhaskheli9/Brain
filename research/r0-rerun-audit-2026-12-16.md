# R0 evidence reproducibility audit — 2026-12-16

Status: partial R0 evidence audit, not promotion. Main inspected at 0739f5fca1e73e97db425d893d000283bd8e07d7; pending PR #219 head d4947739f92831f432f8e28e6c719659e4d8679e and draft #221 head 628e528e46003122ed049573c206be0c399c471c. The v1.4 amendment holds experimental R1–R4 pending protocol repair and integration. No new learner training, sealed evaluation or scientific claim.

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
