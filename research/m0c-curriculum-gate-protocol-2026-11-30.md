# M0c equal-curriculum learnability gate: protocol (v1.3 WP2, 2026-11-30)

**Preregistration. Dev seeds only. It runs only if [WP1](m0c-reward-starvation-protocol-2026-11-30.md) exits PASS. No sealed family is scored here.** Plan: [blueprint v1.3](agi-execution-blueprint-v1.3-2026-11-30.md), section C WP2, findings H01, H02, H04 and H06.

These rules were committed before the WP1 result existed.

## Question

Under a fixed curriculum, identical for every arm, can the backprop-free Brain learn the #216 open train family? If it can, does it use the goal (beat its own goal-blind version) and transfer above the 0.5 goal-blind ceiling on the scattered and barrier holdouts?

## Design

**Script.** [curriculum_protocol.mjs](../game/world/curriculum_protocol.mjs), with `--wp1-analysis research/results/m0c-reward-starvation-analysis-2026-11-30.json`.

**Schedule.** Read unchanged from the WP1 analysis:

- the Brain variant (native or trace-one-step)
- the training stretch S\*
- the stages and their decision shares

Each stage gets ⌊share × budget⌋ decisions, and the last stage (#216 open train) takes the remainder. Every arm runs the same stages in the same order, by decision count. Curriculum layouts are train-half open layouts. `assertNoLeak` refuses any layout key that appears in a dev or holdout split.

**Arms and grids.** These are v1.2 WP2's, unchanged:

| Arm | Grid |
| --- | --- |
| brain-absolute, brain-relative, brain-blind | η ∈ {0.001, …, 0.032}, `fanin`, with the WP1 variant |
| q-absolute, q-relative | α ∈ {0.025, …, 0.8} |
| ac-absolute, ac-relative | LR ∈ {1e-4, …, 3e-2}, backprop comparator, separately labelled |
| random, heuristic | no grid; the heuristic is a reference only |

**Budget.** Exactly 100,000 decisions per learner per seed, curriculum included.

**Scoring.** Frozen at the fixture deadline on train, dev, scattered and barrier, with 4 repeats. The dev, scattered and barrier splits are also scored at ×3 the fixture deadline (H06, secondary).

**Seeds.** 101–110, giving 440 rows. Error rows are kept and score 0.

**Sealed families.** The v1.3 sealed families (comb, rooms2) were hashed in commit 84e3357, before this run. No policy is scored on them in WP2. This refines blueprint H02, which said the gate passes "before any sealed set is generated": the layouts exist only as committed hashes until the gate passes.

## Analysis (fixed): [analyze_m0c_curriculum.py](analyze_m0c_curriculum.py)

**Integrity.** These fail closed:

- missing or duplicate rows
- non-dev seeds
- off-grid values
- a wrong total or per-stage budget
- a stage list that differs from the schedule
- a Brain variant that differs from the schedule
- policy oracle calls
- a blind arm above one goal per pair
- a recorded selection that disagrees with the recomputation

**Selection.** Per learner, the highest mean dev success. Ties go to the smaller value.

**Candidate.** brain-absolute or brain-relative, whichever has the higher selected dev mean. Ties go to absolute.

**Gate.**

| Decision | Condition |
| --- | --- |
| UNINFORMATIVE | the candidate's dev curve is flat across its grid |
| PASS | the candidate's train success at the fixture deadline is ≥ 0.25, and the paired dev difference (candidate − brain-blind, each at its own selected η) has a seed-bootstrap 95% CI lower bound > 0 |
| FAIL | anything else |

**Branches** (blueprint section D):

| Branch | Condition |
| --- | --- |
| D2 | the gate is not PASS, and some q or ac control reaches train ≥ 0.25 |
| D1 | the gate is not PASS, and no control does |
| D3 | PASS, and no Brain coding has heldout − 0.5 CI lower bound > 0 on either family |
| D4 | PASS, brain-relative is above the ceiling on some family, and brain-absolute is on neither |
| transfer-candidate | anything else |

**Reported per arm.**

- train, dev and heldout success
- heldout − 0.5, with a seed-bootstrap CI per family
- the train-to-heldout drop
- ×3 scores

**WP3.** WP3 runs only on a gate PASS. Its candidate is the gate candidate at its selected η. Its control is the q or ac arm with the highest #216 heldout mean, as in v1.2.

## Limits

- A curriculum is shaping, not autonomous exploration.
- The stages come from Brain's own WP1 data, which favours Brain. The controls receive the same schedule, and the gate compares Brain with itself (blind coding), not with the controls.
- The 0.25 threshold is a project choice.
- Dev seeds 101–110 are used a second time after WP1.
