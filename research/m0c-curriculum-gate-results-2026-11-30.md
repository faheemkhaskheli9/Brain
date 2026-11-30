# M0c equal-curriculum learnability gate: results (v1.3 WP2, 2026-11-30)

**Development seeds 101–110. Gate FAIL → branch D2. The sealed families stay closed and WP3 is not run. M0 is still open; HOLD M1–M8; claims.tsv is unchanged.** This executes the [preregistration](m0c-curriculum-gate-protocol-2026-11-30.md) without amendment.

## Provenance

- **Command:** `node game/world/curriculum_protocol.mjs --wp1-analysis research/results/m0c-reward-starvation-analysis-2026-11-30.json --out research/results/m0c-curriculum-gate-10seed-2026-11-30.json --jobs 4`.
- **Settings:** 100,000 decisions per arm per seed, curriculum included; 24 pairs; 4 repeats; `fanin`.
- **Run:** Node 22.23.5, started at `efa78b9` (the WP1 results commit), 932 s.
- **Frozen schedule from [WP1](m0c-reward-starvation-results-2026-11-30.md):**
  - trace-one-step
  - training deadline ×1
  - d1-g1 (50,000 decisions), then dopen-gopen (50,000)
  - same for every learner
  - sha256 `64ec2c828eb3…`
- **Recorded commit:** the raw `commit` field reads `732e2d0`. Commits made during the run changed only the WP3 driver and its test, which this protocol does not import, plus documentation.
- **Raw data:** [brain-result/1](results/m0c-curriculum-gate-10seed-2026-11-30.json), 440 rows, 0 errors.
- **Analysis:** [analyze_m0c_curriculum.py](analyze_m0c_curriculum.py) produced [the analysis file](results/m0c-curriculum-gate-analysis-2026-11-30.json). It is pinned in [m0_evidence_guard.py](m0_evidence_guard.py).

## Results at each arm's dev-selected value (mean of 10 seeds, fixture deadline)

The "Train" column is frozen completion on the training layouts.

| Arm | Selected | Train | Dev | Scattered | Barrier | Train → heldout drop | Dev at ×3 |
|---|---|---:|---:|---:|---:|---:|---:|
| brain-absolute | η 0.032 | 0.062 | 0.025 | 0.017 | 0.022 | 0.042 | 0.091 |
| **brain-relative** (candidate) | η 0.016 | **0.201** | 0.096 | 0.038 | 0.093 | 0.135 | 0.235 |
| brain-blind | η 0.032 | 0.007 | 0.002 | 0.001 | 0.001 | 0.006 | 0.006 |
| q-absolute | α 0.2 | 0.483 | 0.029 | 0.009 | 0.001 | 0.478 | 0.099 |
| q-relative | α 0.025 | 0.904 | 0.439 | 0.152 | 0.092 | 0.782 | 0.724 |
| ac-absolute | LR 0.001 | 0.330 | 0.073 | 0.041 | 0.066 | 0.276 | 0.167 |
| ac-relative | LR 0.001 | 0.499 | 0.182 | 0.083 | 0.137 | 0.389 | 0.278 |
| random | – | 0.000 | 0.000 | 0.000 | 0.000 | 0.000 | 0.001 |
| heuristic (reference) | – | 1.000 | 1.000 | 0.917 | 0.871 | 0.106 | 1.000 |

No tuning curve is flat.

Gate result for brain-relative@0.016:

- Train is 0.201, below the 0.25 threshold. Per-seed values range from 0.02 to 0.29, and 5 of 10 seeds are at or above 0.25.
- Dev − brain-blind = +0.094, with 95% CI [0.067, 0.118].

Training delivery for brain-relative, per stage, was 43% on d1-g1 and 15% on dopen-gopen. For q-relative the same figures are 46% and 18%.

## Findings

1. **The curriculum fixes reward starvation but not learning.**
   - With the d1-g1 stage, every learner receives reward on the open family. Brain's training delivery on dopen-gopen rises from 0.03% in v1.2 to 15%.
   - Even so, Brain's frozen completion on the training layouts stays at 0.20 for relative coding and 0.06 for absolute coding.
   - Every control passes the 0.25 train bar: tabular Q at 0.48–0.90 and actor-critic at 0.33–0.50.
2. **With equal reward exposure, Brain's learner is the bottleneck on this family.** q-relative receives nearly the same delivery stream (46% and 18%) and reaches 0.90 train completion.
3. **Brain does use the goal.** brain-relative beats brain-blind on dev by +0.094 (CI lower bound > 0). brain-absolute is also above blind (0.025 vs 0.002), but that contrast was not tested. Only the 0.25 learnability half of the gate fails.
4. **No arm reaches the 0.5 goal-blind ceiling on heldout families.** The heuristic shows the families are solvable. The drop from train to heldout is largest for the controls that learn most: q-relative goes from 0.90 to 0.12.

## Decision (preregistered, blueprint v1.3 section D)

- **Gate FAIL. Branch D2:** the gate fails for Brain while controls pass it, so Brain's learner is the bottleneck. Same action as D1.
- **Next:** a separate backprop-free credit-rule study before any further task work: identical-transition replay of rare rewards (#208 harness) and fixed vs adaptive trace. No anatomy additions.
- **WP3 is not run.** The comb and rooms2 sealed families stay closed and remain usable for a later protocol version.
- **Not done:** re-tuning the 0.25 bar, a longer budget, or a different schedule after seeing these data.
