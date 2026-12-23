# M0c goal coding and fair controls on independent families: protocol (WP2, 2026-11-30)

**Preregistration, committed before the run.** Blueprint [v1.2](agi-execution-blueprint-v1.2-2026-11-30.md) WP2, blockers G03/G04. Backlog [#112](https://github.com/faheemkhaskheli9/Brain/issues/112), [#153](https://github.com/faheemkhaskheli9/Brain/issues/153). Families from the [goal-pair fixture audit](m0c-independent-goal-pairs-results-2026-11-25.md).

## Question

Does any public-information learner, and the backprop-free Brain in particular, deliver on **never-seen layout families** above the 50% goal-blind ceiling of paired counterfactual goals? Does a relational goal input change that for Brain?

## Families and dynamics

- `buildGoalPairSuite(seed, 24)` ([stateful_goal_pairs.mjs](../game/world/stateful_goal_pairs.mjs)): 24 goal pairs per split. Splits are open **train** layouts, open **dev** layouts (disjoint by a global layout hash), and **scattered** and **barrier** heldout layouts. One-drop dynamics: the first drop while carrying ends the episode.
- Scoring uses `scoreGoalPairs`: both goals of a pair share the episode seed, so a goal-blind policy delivers on at most one (ceiling 0.5, enforced by an assertion). Deadlines are the fixture's (shortest route + 2). 4 repeats per pair.
- **Training** samples train-split tasks with the deadline stretched ×3. Scoring always uses the fixture deadline. This is disclosed: the time-fraction input therefore differs between training and scoring.

## Arms

Script: [goal_coding_protocol.mjs](../game/world/goal_coding_protocol.mjs).

| Arm | Learner | Goal input | Tuned parameter (6 grid points each) |
| --- | --- | --- | --- |
| brain-absolute | backprop-free Brain, `aligned` layout | one-hot goal plane | η 0.001–0.032 |
| brain-relative | same | engineered signed goal offset (agent-relative) | η |
| brain-blind | same | goal plane and at-goal flag zeroed | η |
| q-absolute | tabular Q, ε 0.2, γ 0.95 | key: absolute cells | α 0.025–0.8 |
| q-relative | same | key: engineered offset to the current target (item or goal) | α |
| ac-absolute | backprop actor-critic MLP (64 tanh units, Adam, [rl.mjs](../game/world/rl.mjs)) | one-hot | LR 1e-4–3e-2 |
| ac-relative | same | engineered goal offset | LR |
| random | legal stepwise uniform | blind | – |
| heuristic | public maze BFS over discovered walls | absolute | – (reference only, not a learner) |

The Brain step normaliser is `fanin`, the mode WP1 chose for the native arm ([WP1 results](m0c-step-norm-results-2026-11-30.md)). The tabular and gradient arms are comparators, not the creature. Relational inputs and keys are **supplied abstractions**, not learned ones.

## Budget and seeds

- 100,000 exact training decisions per arm and seed. The v1.1 development default is 20,000. **Disclosed pilot** on seed 111 (outside the tuning seeds): at 20,000 decisions no learner received usable reward (random 0%, best learner 0–2% train). At 100,000, `q-relative` reached 49% dev, 25%/13% scattered/barrier and `ac-relative` 18%/18%/15%, while Brain absolute/relative delivered 1 and 0 times in about 4,230 training episodes. This pilot also exposed a `q-relative` wiring error (its key needs the absolute observation), fixed before this registration.
- Seeds 101–110. Confirmation seeds 1–20 and the WP3 families are not touched.

## Preregistered rules

1. Selection per learner: highest mean **dev** success over the 10 seeds (diverged rows score 0; ties go to the smaller value). Heldout scores are recorded for every row but count only at the selected value.
2. Primary outcome per family: heldout success − 0.5 (goal-blind ceiling), seed-paired bootstrap 95% CI.
3. Secondary: brain-relative − brain-absolute and best Brain − strongest non-oracle control (heldout mean over both families), paired by seed.
4. WP3 candidate: the Brain arm (absolute or relative) with higher mean heldout success. The strongest control is the non-Brain learner with the highest mean heldout success. If no Brain arm exceeds the blind ceiling on either family, WP3 is still run as preregistered but its expected outcome is HOLD, as section D of v1.2 states.
5. Decision branches follow v1.2 section D. No claims.tsv change from this exploratory run.

## Known limits

- One generator for all families: the heldout families share the dynamics, deadline rule and generator code.
- Ten seeds, exploratory; tuning and heldout evaluation use the same seeds (heldout never steers tuning).
- `q-relative`'s key also gives the item offset before pickup, while Brain's relational adapter replaces only the goal plane. Its advantage is engineered information, so it is reported as such.
