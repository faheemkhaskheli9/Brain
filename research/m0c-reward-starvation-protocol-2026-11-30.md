# M0c reward-starvation diagnostic: protocol (v1.3 WP1, 2026-11-30)

**Preregistration. Dev seeds only; it opens no sealed set and makes no promotion claim.** Plan: [blueprint v1.3](agi-execution-blueprint-v1.3-2026-11-30.md), section C WP1, finding H01.

## Question

In v1.2 WP2 the backprop-free Brain delivered in ≤ 0.04% of training episodes on the #216 open train family. Is that because it never reaches reward (exploration), or because it does not learn from the reward it gets (credit)? And which easier cells of the same family can it learn?

## Design

**Script.** [reward_starvation_protocol.mjs](../game/world/reward_starvation_protocol.mjs). Curriculum cells come from [goal_curriculum.mjs](../game/world/goal_curriculum.mjs).

**Cells.** Item-to-start distance d ∈ {1, 2, 3, open} × goal distance g ∈ {1, 2, open}, giving 12 cells.

- Layouts are open 5×5 with paired counterfactual goals (goal-blind ceiling 0.5).
- The fixture deadline is the shortest route, as in #216.
- The (open, open) cell is the #216 train split of each seed.
- Every other cell uses only layouts whose `layoutKey` digest lies in the train half. These cannot equal a dev layout. Holdout and sealed layouts have walls, so they cannot match.

**Stretch.** The training deadline is the fixture deadline × {1, 3, 6, 12}.

**Arms.**

| Arm | Details |
| --- | --- |
| Brain native | `fanin` step norm, absolute goal coding, aligned layout, η ∈ {0.004, 0.008, 0.016} |
| Brain trace-one-step | traces cleared before every decision, η ∈ {0.008, 0.016, 0.032} |
| Legal random walk | the same task stream as the Brain arms |

The Brain η values are the v1.2 WP1 `fanin` best and one grid point either side.

**Budget.** Exactly 50,000 training decisions per row, which is half the v1.3 per-arm cap and keeps the grid within the 2 h cap. Every arm of a (cell, stretch, seed) gets the same task sequence.

**Scoring.** Frozen, on the same 24 cell pairs, at the fixture deadline (×1), 4 repeats.

**Seeds.** 101–110. In total: 12 cells × 4 stretches × 7 arms × 10 seeds = 3,360 rows. Rows that error are kept and score 0.

## Disclosed pilot

Before this preregistration, a pilot on seed 111 (not a dev seed) ran cells d1-g1, d2-g2 and open-open at stretches ×3 and ×12, at full budget.

- **d1-g1 ×3:** frozen 0.47–0.49 for native@0.016 and for trace@0.016 and @0.032. Random scored 0.
- **d2-g2:** frozen ≤ 0.04.
- **open-open:** frozen 0 for every arm. The Brain delivery rate was ≤ 5%.

The pilot set the budget and the runtime estimate. No rule below was changed after seeing it.

## Analysis (fixed): [analyze_m0c_reward_starvation.py](analyze_m0c_reward_starvation.py)

Each statistic is a mean over 10 seeds per (arm, cell, stretch). Each Brain arm in each unit gets one class:

| Class | Rule |
| --- | --- |
| `learns` | frozen completion ≥ 0.25 |
| `partial` | not `learns`, and Brain training delivery rate > random's + 1 pp |
| `credit-limited` | neither of the above, and random delivered at least once in training |
| `no-reward` | neither of the above, and random never delivered |

The plan's single "exploration-limited" class is split into `partial` and `no-reward`. This makes "random also never reaches reward" (branch D1′) explicit.

**Choices.**

1. **η per variant.** The η with the most `learns` units out of 48. Ties go to the higher mean frozen completion, then the smaller η.
2. **Variant.** The variant with more `learns` units. Ties go to the higher mean frozen completion, then trace-one-step.
3. **WP2 training stretch S\*.** The stretch with the most `learns` cells for the chosen arm. Ties go to the smaller stretch.
4. **WP2 schedule.**
   - The stages are the `learns` cells at S\* other than open-open, in ascending (d, g) order with open last, followed by open-open.
   - Open-open gets 50% of the decision budget, and earlier stages share the other 50% equally.
   - If open-open is the only cell that learns, it gets 100%.
   - The schedule is set by decision count only and is identical for every WP2 arm.

**Exit.**

- **PASS:** a schedule exists.
- **NEGATIVE:** no cell learns at any stretch. Then:
  - **D1 (credit):** some unit is `partial` or `credit-limited`. Next is a separate backprop-free credit-rule study.
  - **D1′:** every unit is `no-reward`. Next, the family must be shortened.
- NEGATIVE stops v1.3 before WP2. No sealed set is created.

## Limits

- The 0.25 learnability threshold and the 1 pp margin are project choices.
- Frozen completion on paired goals can reach 0.5 without goal use, so `learns` is not evidence of goal use. WP2's gate adds the blind-coding comparison.
- The cell layouts are the training layouts, so frozen completion is in-sample.
