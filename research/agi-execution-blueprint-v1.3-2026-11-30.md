# Brain research execution blueprint v1.3: learnability before transfer

Date: 2026-11-30. Status: **executed 2026-11-30 (Rounds 40–42): WP1 PASS, WP2 gate FAIL → D2, WP3 not run; M0 open**. Baseline: branch `ccr-11f70d0a-h3sj8t` at 41d7c94 (PR #219, v1.2 WP1–WP4) on top of main 0739f5f. It supersedes the *operational order* of [v1.2](agi-execution-blueprint-v1.2-2026-11-30.md). v1.1's contract (sections C, E) and v1.2's sealing rules stay in force unless changed below. v1.0–v1.2 and the [review ledger](agi-review-ledger.md) stay intact. Backlog: [#112](https://github.com/faheemkhaskheli9/Brain/issues/112), [#120](https://github.com/faheemkhaskheli9/Brain/issues/120), [#136](https://github.com/faheemkhaskheli9/Brain/issues/136), [#153](https://github.com/faheemkhaskheli9/Brain/issues/153), [#154](https://github.com/faheemkhaskheli9/Brain/issues/154).

**Goal of v1.3:** find out why the backprop-free Brain gets no reward on the transfer family.

- First, show that Brain can *learn* that family under a preregistered curriculum that is the same for every arm.
- Only then repeat the sealed transfer test, on **new** sealed families.
- If Brain cannot learn the family, record the negative and stop before any sealed set is opened.

M0 stays open and M1–M8 stay on HOLD until a confirmation passes.

## A. Where v1.2 ended (Rounds 33–38)

| WP | Outcome | Evidence |
| --- | --- | --- |
| WP0 | Backlog merged (#211, #214, #216, #208), and the ledger renumbered | Round 33, #218 |
| WP1 | `GAINS.stepNorm` added (`legacy` default, `fixed`, `fanin`). Native Brain best is 0.55 at η 0.008, but its window is 1 point (**NEGATIVE**). Trace-one-step has a 3-point window, no-hidden a 2-point window | Round 34 |
| WP2 | No learner beats the 0.5 goal-blind ceiling on #216 holdouts. Brain delivers in ≤ 0.04% of training episodes and scores 0 everywhere. q-relative reaches 13%/8%, the heuristic 92%/87% | Round 35 |
| WP3 | **HOLD.** The candidate scores 0/0 on sealed rooms/maze. q-relative reaches 81.5% on its training layouts but only 3.1%/0.0% on sealed families. P1 −0.016, P2 −0.500 | Round 36 |
| WP4 | M0d audit harness and evidence guard (blob pins, exact re-derivation). The #131 sweeps are archived | Rounds 37–38 |

## B. New blocking findings

| ID | Finding | Correction in v1.3 |
| --- | --- | --- |
| H01 | **Reward starvation.** Brain delivers in 0.03–0.04% of 100,000-decision training runs on random open layouts with tight deadlines. This holds at every η and with every goal coding (Round 35). It does learn the fixed-start one-drop family (Rounds 29–31, 34). | WP1 measures where Brain starts to get reward. WP2 adds a curriculum that is the same for all arms. |
| H02 | **WP3 could not inform.** The η selection was a tie at 0, so the frozen candidate had never learned the training family. The sealed test then spent a sealed set on a null learner. | A learnability gate (WP2) must pass before any sealed set is generated or opened. The analyzer flags an all-equal tuning grid as `UNINFORMATIVE`, and the protocol stops. |
| H03 | **Sealed rooms/maze are opened** (Round 36). | They serve as regression references only. WP3 needs two new sealed families, hashed before WP2 training. |
| H04 | **The strongest control memorises.** q-relative drops from 81.5% on training layouts to 0–3% on new topologies, so P1 against it is a weak bar. | P2 (candidate − goal-blind ceiling) stays a primary contrast. Train-to-heldout drop is reported for every arm. No new engineered control is added to make P1 look harder. |
| H05 | **Native's stability margin is one η doubling, and traces narrow it** (Round 34). | Brain's variant (native or trace-one-step, both backprop-free, both `fanin`) is chosen on WP1 dev data by a preregistered rule, and η is re-tuned per family with equal search budgets. |
| H06 | **Deadline mismatch.** v1.2 trained at ×3 the fixture deadline and scored at ×1. | Report scores at both deadlines. The primary score stays at the fixture deadline. |
| H07 | **CI artifacts are unreachable from the authoring container.** Results were rebuilt from job-log base64 lines by hand (Round 38). | WP0 adds a tested extractor that checks byte length and schema. |
| H08 | **README sweep sections disagree with the 2026-11-30 re-runs.** Examples: orient fails 10/10, and SI has no forgetting to reduce. | WP0 adds a dated "current code" pointer in each README section, keeping the old numbers. |

## C. Work packages (one falsifiable change per PR, in order)

### WP0: Housekeeping (no science)

1. Merge PR #219 (v1.2 WP1–WP4) and point AGENTS.md at v1.3.
2. Add `research/extract_log_evidence.py` (H07). It decodes `SWEEP_B64`-style lines, checks the `SWEEP_END` byte count and validates the result with `result_schema`. Test it on one archived file.
3. Add README pointers from the sleep, k-WTA, timeout, orient and SI sections to the 2026-11-30 note (H08). Then close #131.
4. Exit: main CI green, and the evidence guard still re-derives all v1.2 pins.

### WP1: Reward-starvation diagnostic (dev only, no learner change)

The question: is Brain's failure on the #216 open train family an exploration problem or a credit-assignment problem?

1. Grid on the #216 open train family, dev seeds 101–110:
   - item-to-start distance d ∈ {1, 2, 3, open}
   - goal distance g ∈ {1, 2, open}
   - training deadline stretch ∈ {×1, ×3, ×6, ×12}
2. Arms:
   - Brain native-`fanin` and trace-one-step-`fanin`, each at its WP1-v1.2 best η and one point either side
   - legal random walk
3. Metrics, per cell:
   - training delivery rate
   - frozen train-layout completion
   - the share of decisions taken after the first reward
4. Brain is "credit-limited" in a cell if its delivery rate is ≤ random's delivery rate + 1 pp but random still delivers at least once. Otherwise it is "exploration-limited".
5. Preregistered choice of Brain variant: the variant with the larger number of cells where frozen completion ≥ 0.25. If tied, the variant with the higher mean frozen completion; if still tied, trace-one-step (wider v1.2 window).
6. Exit: a frozen curriculum schedule for WP2 (section C.WP2.1), built from the cells where the chosen variant learns. If no cell reaches 0.25 frozen completion, record **NEGATIVE** and go to branch D1. Do not start WP2.

### WP2: Curriculum learnability and transfer on #216 (dev seeds 101–110)

1. Curriculum, fixed before the run and identical for every arm:
   - Stages come from the WP1 cells in order of increasing difficulty, ending at the #216 open train distribution.
   - The schedule is set by decision count, not by an arm's performance. A performance-adaptive schedule would give each arm a different data stream.
   - Curriculum layouts are drawn from the open train generator only. Their `layoutKey`s are checked against dev, holdout and every manifest.
2. Arms, with equal exact decision budgets (≤ 100,000 per arm per seed, curriculum decisions included):
   - Brain with absolute, relative and blind goal coding (WP1 variant)
   - q-absolute, q-relative
   - shared gradient actor-critic absolute/relative (#153, separately labelled)
   - random
   - heuristic (reference only)
   - every learner tuned on dev with equal grid size
3. **Learnability gate** (on dev, before any sealed set exists). The Brain candidate must reach:
   - frozen completion ≥ 0.25 on train layouts, at the fixture deadline
   - dev completion above its own blind-coding arm, paired CI lower bound > 0

   If all η tie, the result is `UNINFORMATIVE` and the protocol stops.
4. Outcomes reported per arm:
   - heldout completion minus 0.5 on scattered/barrier
   - train-to-heldout drop
   - scores at ×1 and ×3 deadlines
5. Exit:
   - The preregistration, schedule hash and analyzer are committed before the run.
   - The analyzer recomputes every selection, gate, budget and curriculum-leakage check.
   - If the gate fails, record it, go to branch D2, and do not run WP3.

### WP3: Fresh sealed confirmation (only if the WP2 gate passed)

1. Before WP2 training, generate and commit the hashes of two new sealed families:
   - **S1:** a topology no protocol has used, for example corridor/branch layouts from a new generator module.
   - **S2:** rooms from the v1.2 generator with a seed salt range never used (weaker independence, disclosed).

   Rooms/maze 2026-11-30 run as a regression row only.
2. Freeze code, config and the WP2 analysis. Run 20 paired evaluation seeds, with no optional stopping.
3. Two primary contrasts, Holm at 0.05:
   - P1: candidate − strongest non-oracle control
   - P2: candidate − 0.5 goal-blind ceiling
4. PASS uses v1.1 C5 thresholds, unchanged:
   - ≥ +0.10 over the strongest control, with paired 95% CI lower bound > 0, in **each** of S1 and S2
   - `continual_guard.py` retention non-inferiority > −0.05
   - no leakage, budget or reproducibility violation
5. Any failure means HOLD, with the branch in section D. Never re-tune on opened sets.

### WP4: Extend M0d to v1.3 artifacts

1. Pin the WP1–WP3 raw files in `m0_evidence_guard.py` and re-derive every analysis exactly.
2. Add mutation tests, each of which must fail closed:
   - a curriculum stage that contains a dev, heldout or sealed `layoutKey`
   - a schedule that differs between arms
   - curriculum decisions left out of the budget
   - a gate decision recomputed with a dropped row
   - a sealed hash changed after training
3. Exit: M0 is declared complete only if WP3 passed **and** WP4 is green.

## D. Decision tree

| ID | Outcome | Next step |
| --- | --- | --- |
| D1 | WP1: Brain never reaches 0.25 even at d = 1 with ×12 deadline, while random delivers | Credit-assignment bottleneck. Run a separate backprop-free credit-rule study before any task work: identical-transition replay of rare rewards (#208 harness), and fixed vs adaptive trace. No anatomy additions. |
| D1′ | WP1: random also never delivers in the hardest cells | The task is too sparse for any blind exploration. Shorten the family; do not tune the learner. |
| D2 | WP2 gate fails for Brain but a control passes it | Brain's learner is the bottleneck on this family. Same action as D1. |
| D3 | Gate passes; no Brain coding exceeds 0.5 on heldout | Brain learns but does not generalise. Next: relational coding (as v1.2 D row 1) with a learned feature (#65, M4a) vs the engineered adapter. |
| D4 | Gate passes; relative > 0.5, absolute does not | Input-coding bottleneck. The adapter is engineered; do not claim learned abstraction. |
| D5 | WP3 passes on one sealed family only | HOLD. Report the family interaction and add a third independent generator. |
| D6 | WP3 and WP4 pass | Close M0. Open M1a (v1.1 section D) with the frozen config. |

## E. Out of scope

- M1–M8 work: options, memory changes, structural growth, planning, multimodal, creativity.
- Changes to the default Brain World learner. `GAINS.stepNorm` stays `legacy` by default.
- claims.tsv updates unless WP3 passes.
- Gradient and LLM models are comparators only, always labelled separately.

## F. Resource caps

| Scope | Cap |
| --- | --- |
| Per arm per seed | ≤ 100,000 exact decisions on dev and confirmation, curriculum included |
| WP1 grid | ≤ 2 h local CPU or one CI evidence workflow |
| WP2 and WP3 | ≤ 3 h each, or one CI evidence workflow each |
| Failing arm | Stop rather than scale it, and record why |
| Diverged and timeout rows | Kept, scored 0 |

## G. Adversarial review of this plan

- A curriculum is shaping. A WP2 pass shows learnability under a fixed schedule, not autonomous exploration, and must be reported that way.
- The schedule is built from WP1 cells where Brain learns. This favours Brain against controls. The controls receive the same schedule, and P2 (vs the ceiling) does not depend on control strength.
- The gate threshold (0.25) and the credit/exploration rule (random + 1 pp) are project choices. They are fixed before data.
- S2 reuses a generator whose sibling family has been opened. S1 must be a generator no protocol has run, or WP3 has only one independent family.
- Curriculum layouts near the start may resemble holdout sub-paths. Leakage is checked by exact `layoutKey` only; this does not cover near-duplicates, which is disclosed.
- Tuning twice (variant in WP1, η in WP2) on the same dev seeds overfits to them. Sealed seeds and families remain untouched until WP3.

## Version history

- v1.0: initial M0–M8 structure, rounds 0–4.
- v1.1: rounds 5–8; blockers F01–F11; exact budgets; snapshot contract.
- v1.2: Rounds 24–30 and the #216 audit; blockers G01–G09; WP0–WP4 executed in Rounds 33–38, WP3 HOLD.
- v1.3 (this): Rounds 33–38. Blockers H01–H08. A reward-starvation diagnostic, then a preregistered equal-curriculum learnability gate, then fresh sealed confirmation and the M0d extension. **No new learning result is claimed.**
