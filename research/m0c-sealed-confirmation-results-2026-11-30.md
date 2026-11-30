# M0c sealed two-family confirmation: results (WP3, 2026-11-30)

**Decision: HOLD. M0 stays open; M1–M8 stay on HOLD; claims.tsv unchanged.** Executes the [preregistration](m0c-sealed-confirmation-protocol-2026-11-30.md) without amendment.

**Provenance.**

- Command: `node game/world/sealed_confirmation.mjs --wp2-analysis research/results/m0c-goal-coding-analysis-2026-11-30.json --wp2-result research/results/m0c-goal-coding-10seed-2026-11-30.json --out research/results/m0c-sealed-confirmation-20seed-2026-11-30.json`, Node 22, local container.
- Started at `ffa4e0c`, where the WP2 analysis was frozen and committed. The raw `commit` field reads `26ee78b` (HEAD at write time); the only commit in between added docs.
- The sealed manifest was committed in `513acd5`, before any WP3 training. Every row's family hashes match it, as checked by the analyzer.
- After the preregistration commit and before this run, the analyzer gained one fix: it takes the episode count from any `ok` row instead of the candidate's first row (commit `e356b0d`, before any WP3 data existed).
- Raw data: [brain-result/1](results/m0c-sealed-confirmation-20seed-2026-11-30.json), 80 rows, 0 errors. Analysis: [analysis](results/m0c-sealed-confirmation-analysis-2026-11-30.json).

## Results (seeds 1–20, frozen WP2 configuration)

| Arm | Train layouts (#216 open) | Rooms (sealed) | Maze (sealed) |
|---|---:|---:|---:|
| brain-absolute @ η 0.001, `fanin` (candidate) | 0.000 | 0.000 | 0.000 |
| q-relative @ α 0.05 (strongest control) | 0.815 | 0.031 | 0.000 |
| random | 0.000 | 0.000 | 0.000 |
| heuristic (reference) | 1.000 | 0.791 | 0.725 |

## Primary contrasts (exact paired sign-flip, Holm over 2)

| Test | Mean diff | 95% bootstrap CI | Holm p |
|---|---:|---|---:|
| P1 candidate − control | −0.016 | [−0.021, −0.011] | 7.6e-6 |
| P2 candidate − 0.5 ceiling | −0.500 | [−0.500, −0.500] | 3.8e-6 |

Per family, candidate − control is −0.031 on rooms and −0.0003 on maze. Both PASS conditions fail, so the decision is **HOLD**. The direction is opposite to the hypothesis: the candidate is significantly worse than both the control and the ceiling.

## Findings

1. **The frozen Brain candidate scores 0 everywhere**, as WP2 predicted. WP2 tuning could only break a tie among η values that all scored 0.
2. **The strongest control memorises and does not transfer.** Tabular Q with an engineered target-offset key reaches 81% on its training layouts but 3% on rooms and 0% on maze. In WP2 it reached 8–13% on the #216 holdouts. The second generator's topologies are harder for it than #216's, which supports v1.2's concern that #216 holdouts were easier.
3. **The sealed families are solvable from public information.** The public heuristic scores 79% and 73%; random scores 0%.
4. Retention: the default Brain World learner is unchanged by v1.2 (`GAINS.stepNorm = "legacy"`), and `continual_guard.py` still passes.

## Consequence

- M0 is **not** complete; the WP4 exit rule requires WP3 PASS.
- This sealed set is now opened. Any follow-up (for example a curriculum that lets Brain receive reward on the training family) needs a new protocol version and **new** sealed families. This set may serve only as a regression reference.
