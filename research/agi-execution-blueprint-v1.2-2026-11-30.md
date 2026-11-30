# Brain research execution blueprint v1.2 — M0 close-out plan

Date: 2026-11-30. Status: **proposed plan, not executed; no new scientific result**. Baseline: main [af40c8d](https://github.com/faheemkhaskheli9/Brain/commit/af40c8d2371f1db157e09f916d9eccd2913a5833) plus the evidence in open PRs #207, #208, #211, #214, #215 and #216 (read from their branches, not merged). Supersedes the *operational order* of [v1.1](agi-execution-blueprint-v1.1-2026-11-12.md); v1.1's contract (sections C, E) stays in force unless changed below. v1.0, v1.1 and the [review ledger](agi-review-ledger.md) stay intact. Backlog: [#120](https://github.com/faheemkhaskheli9/Brain/issues/120), [#136](https://github.com/faheemkhaskheli9/Brain/issues/136).

**Goal of v1.2:** close M0 with one frozen, width-independent learner configuration that either shows goal transfer above the goal-blind ceiling on two sealed, independently generated families, or is recorded as a clean negative. M1–M8 stay on HOLD until then.

## A. Where v1.1 stands

| Item | Status | Evidence |
| --- | --- | --- |
| M0a isolated frozen scoring | Done | #195 (20d69ff) |
| M0b exact decision budgets | Done | #196/#201 (c4f4177) |
| M0c fair baselines and generators | Partial: public-history tabular Q on a repeated task only; independent goal-pair fixtures in PR #216 (unmerged); no tuned control on a transfer family | Rounds 23–24; #216 |
| M0c learnability diagnostics | Executed, Rounds 24–30 | below |
| M0d mutation and audit harness | Partial: `continual_guard.py`, `test_continual_live.mjs`; replay harness in PR #207/#208 (duplicates, unmerged); empty-metrics hole in PR #211 | #154, #211 |

### What Rounds 24–30 established

| Round | Finding | Consequence for v1.2 |
| --- | --- | --- |
| 27 | `Brain.learn` and `Brain.sleep` divide lrP/lrV by `1 + hh`, a running mean of \|h\|² ([brain.js:382-395](../game/world/brain.js), [brain.js:428-429](../game/world/brain.js)). Effective step is 40–80× below nominal on construct tasks. | Effective step depends on hidden width and input scale. Every architecture ablation is confounded until this is fixed. |
| 28 | At the inherited step (×1) no arm learns (~3%). | Default GAINS are tuned for Brain World only; construct results need their own dev-selected step. |
| 29 (PR #214) | At matched per-weight step η = 0.004, native beats goal-masked on trained goals by +38.6 pp (Holm p 1e-5), above the 1/3 goal-blind ceiling. | First Holm-significant goal-use result, trained goals only. |
| 30 (PR #214) | At each arm's own step: no-hidden beats native by 10.7 pp (Holm 0.035); eligibility λ = 0.85 vs one-step: no difference. Wide family (19 trained goals): heldout 21.4% vs 1/5 ceiling, +1.4 pp, CI [−1.3, +4.1]: **no transfer**. 82/200 selection rows diverged. | The hidden layer and traces have no supported benefit. One-hot goal coding does not transfer. Usable step windows are narrow. |
| Fixture audit (PR #216) | Paired counterfactual goals, 50% goal-blind ceiling, open train/dev and scattered/barrier holdouts. Goal-aware heuristic 87.5–90% on holdouts; random 0%. | Holdout families are solvable from public information. Learner transfer unmeasured. |

## B. New blocking findings (code- or evidence-backed)

| ID | Finding | Correction in v1.2 |
| --- | --- | --- |
| G01 | Step normaliser `1 + hh` couples learning rate to hidden width and input scale (Round 27). | WP1: opt-in width-independent normaliser; default Brain World unchanged. |
| G02 | Narrow step windows: native usable only at 0.004, diverges at 0.008 on 6/20 seeds (Round 30). | WP1: report the stable-step window and divergence rate as primary diagnostics, not only best score. |
| G03 | One-hot goal plane gives no heldout gain over the goal-blind ceiling (Round 30 B1). | WP2: preregistered relational goal adapter arm, labelled as engineered input, not learned abstraction. |
| G04 | No tuned public-information control on a transfer family. Tabular Q was tested only on a repeated task (Round 24). | WP2: tabular public-history Q and shared gradient RL (#153) tuned on dev with the same search budget. |
| G05 | Hidden-layer and eligibility claims reversed or null at own step (Round 30). | Treat both as unsupported. No architecture change may rely on them. |
| G06 | Ledger numbering collision: PR #214 and PR #215 both append "Round 29"; #216 appends an unnumbered entry. | WP0: merge in order and renumber at merge time; entries stay append-only. |
| G07 | PR #207 and PR #208 both implement identical-transition replay for the same question. | WP0: keep one, close the other with a link; preserve both result files if either was archived. |
| G08 | `result_schema.validate()` accepts `metrics: {}` (PR #211). | WP0: merge #211 before any new archived result. |
| G09 | `implementation-status.md` was last checked 2026-11-12, before Rounds 24–30. | WP0: refresh rows #112, #153, #154. |

## C. Work packages (one falsifiable change per PR, in order)

### WP0 — Consolidate the open backlog (no science)

1. Merge #211 (schema), then #214 (Rounds 29–30), then #216 (fixtures). Rebase each on main; renumber ledger headings so rounds are sequential (G06).
2. Close #215 as superseded by this v1.2; its branching plan is folded into sections C and D.
3. Pick one of #207/#208 (G07). Prefer the one whose test proves replay-native reproduces the logging learner's weights exactly.
4. Refresh `implementation-status.md` (G09). Point AGENTS.md at v1.2.
5. Exit: main CI green; every archived result passes the strengthened schema; ledger rounds sequential.

### WP1 — Width-independent step normaliser (#112, #65)

1. Add `GAINS.stepNorm`: `"legacy"` (default, `1 + hh`) and `"fanin"` (divide by active input count, or a fixed reference scale). Apply the same policy in `learn` and `sleep`.
2. Tests: legacy bit-identical on `test_brain.mjs` and checkpoints; finite updates at zero and high activity; widths 0, 16, 64; save/load round trip; frozen-scoring invariance.
3. Dev-only grid over η for native, no-hidden and trace-one-step under `"fanin"`; report usable window (η range with < 10% divergence) and divergence rate per arm.
4. Exit: a single frozen config per arm with a usable window at least 2 grid points wide, or a recorded negative. No promotion claim.

### WP2 — Goal coding and fair controls on independent families (#112, #153)

Families: PR #216 open train/dev, scattered and barrier holdouts (goal-blind ceiling 50%). Equal exact decision budgets, dev-only tuning with equal search budgets.

Arms:

- native Brain, one-hot goal plane (WP1 config)
- native Brain + relational goal adapter (agent-relative goal offset; engineered input, disclosed)
- goal-masked Brain (ceiling check)
- tabular public-history Q (absolute and relative keys)
- shared gradient actor-critic (#153), separately labelled
- legal stepwise random
- goal-aware public heuristic, reference only

Primary outcome: heldout real completion minus the 50% goal-blind ceiling, per family.

Exit: preregistration committed before the run; 10 dev seeds; analyzer gates recompute every step choice, ceiling, budget and oracle-call count.

### WP3 — Sealed confirmation (#112, #154)

1. Freeze code, config and analysis. Generate two **new** sealed family manifests (seeds and generator parameters not used in WP1–WP2); record their hashes before training.
2. 20 paired evaluation seeds. No optional stopping; final count fixed by WP2 variance and a resource cap set in advance.
3. Two primary contrasts only, Holm at 0.05:
   - candidate − strongest non-oracle control on heldout completion
   - candidate − goal-blind ceiling on heldout completion
4. Promotion (v1.1 C5 thresholds, unchanged): ≥ +0.10 absolute over the strongest control, paired 95% CI lower bound > 0, in **each** sealed family; retention non-inferiority > −0.05 on the existing `continual_guard.py` suite; no leakage, budget or reproducibility violation.
5. Any failure → HOLD with the specific branch in section D. Never re-tune on opened sealed results; a changed protocol needs a new version and new sealed families.

### WP4 — Close M0d (#154, #131)

1. Extend the mutation harness to the WP1–WP3 artifacts: corrupted state, aliased arrays, eval RNG drift, changed split fingerprint, omitted failed row, extra decision, free oracle call, empty metrics, changed checkpoint.
2. Every mutation must fail closed; honest null results must still validate.
3. Write `brain-result/1` for the remaining README sweeps listed in #131 (sleep, k-WTA, timeout, orienting, SI).
4. Exit: M0 declared complete in the ledger only if WP3 passed **and** WP4 is green. Otherwise M0 stays open with the negative recorded.

## D. Decision tree after WP2/WP3

| Outcome | Next step |
| --- | --- |
| Relational adapter transfers, one-hot does not | Input-coding bottleneck. Next: learn the relational code (local predictive features, #65, M4a) and compare with the engineered adapter. Do not claim learned abstraction from the adapter. |
| Neither transfers; tabular relational Q does | Brain's learner is the bottleneck. Separate backprop-free credit-rule experiment; no anatomy additions. |
| No public-information learner transfers | Repair the task family (deadline, layout difficulty) before touching the learner. |
| Transfer on one family only | HOLD; report the family interaction; add a third independent generator. |
| Everything passes WP3 + WP4 | Open M1a (v1.1 section D) with the frozen config. |

## E. Out of scope for v1.2

Options, memory/replay changes, structural growth, planning, multimodal and creativity work (M1–M8) stay on HOLD. No changes to the default Brain World learner; WP1 is opt-in. No claims.tsv updates unless WP3 passes. LLM and gradient models remain separately labelled comparators.

## F. Resource caps

- Per arm per seed: ≤ 8,000 exact training decisions on dev, ≤ 20,000 on confirmation.
- Per protocol: ≤ 60 min local CPU or one CI evidence workflow; stop rather than scale a failing arm, and record why.
- Diverged rows are kept and score 0.

## G. Adversarial review of this plan

- A width-independent normaliser is not representation-independent: tune each arm separately with equal search budget, and report windows, not just maxima.
- The relational adapter supplies the abstraction the creature should learn; a pass shows input coding matters, not that Brain discovers relations.
- PR #216 holdouts were built with rejection sampling for short feasible routes; they may be easier than open-world layouts. WP3 needs a second generator, not only new seeds.
- 50% goal-blind ceiling on paired goals makes small transfer effects hard to separate; power must come from WP2 variance, not assumption.
- Merging #214 makes Rounds 29–30 canonical; its no-hidden result holds at one family, 8,000 decisions and 5 dev seeds.

## Version history

- v1.0: initial M0–M8 structure, rounds 0–4.
- v1.1: rounds 5–8; blockers F01–F11, exact budgets, snapshot contract, ordered M0 PRs.
- v1.2 (this): Rounds 24–30 and the PR #216 audit; blockers G01–G09; WP0–WP4 to close M0 with a width-independent learner, relational-goal and fair-control comparison on independent families, sealed confirmation and a completed mutation harness. **No new learning result is claimed.**
