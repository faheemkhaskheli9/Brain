# STDP window vs missing spikes: results (2026-12-22)

Test 1 from the [2026-12-22 literature scan](literature-scan-2026-12-22.md), hypotheses **H053/H142**. Script: [stdp_window_deletion.py](stdp_window_deletion.py) (protocol, pilot log and frozen gains are in its docstring). Per-seed rows: [data/stdp_window_deletion_2026-12-22.csv](data/stdp_window_deletion_2026-12-22.csv). Inspected commit: `9c76416` (branch `docs/literature-scan-20261222`). Brain Lab toy only; the creature and `game/sim.py` are untouched.

**Paper claim tested (author-reported, preprint):** Danesh et al., [arXiv:2612.04176](https://arxiv.org/abs/2612.04176): post-before-pre depression shrinks a pattern detector's spare-input margin so one missing input spike can silence it.

## Setup (measured, not tuned on held-out seeds)

One event-driven LIF neuron, 200 Poisson afferents at 10 Hz, a frozen 50 ms pattern in about 25% of segments, 200 s of training, 60 s of test with plasticity off. Three windows:

- **A**: the `game/sim.py` rule (symmetric exponential, equal gains), at the shared gain 0.03.
- **B**: the paper's window (short potentiation, depression of early inputs, no post-before-pre depression, 1 ms lobe, per-spike weight loss).
- **C**: B plus post-before-pre depression (gain 0.015). One factor changed.

Gains were piloted on dev seeds 100-104 and frozen before the held-out run on seeds 0-19.

## Results (held-out seeds 0-19)

| Arm | Learned (hit >= 0.9, false alarms <= 1 Hz) | Hit at k = 1 | k = 2 | k = 3 | Spare strong spikes before firing |
|---|---|---|---|---|---|
| A, game rule | 0/20 (all weights go to 1, fires ~180 Hz) | n/a | n/a | n/a | n/a |
| B, paper window | 17/20 | 1.000 | 0.983 | 0.890 | 12.1 |
| C, B + post-before-pre depression | 11/20 | 1.000 | 0.983 | 0.917 | 12.5 |

Hit rates and margin are means over the seeds where that arm learned. k is the number of strong pattern spikes deleted before the neuron's intact firing time.

- **Primary (preregistered), B vs C at k = 1, paired over the 11 seeds where both learned:** mean difference +0.000, exact sign test p = 1.0. **The prediction B > C is refuted in this toy.** Every learned detector, in both arms, survived one missing spike.
- **Unfiltered secondary:** k = 1 hit rate was 1.000 on every seed where B or C detected anything; no seed fell below 0.5.
- **Secondary A vs B:** not testable, because A never learned.
- **Exploratory (not preregistered):** B learned on 6 seeds where C failed, and C never learned where B failed (exact sign test on the 6 discordant seeds, p = 0.031). In this toy, post-before-pre depression cost **learning success**, not robustness of what was learned.

## What this means

- **Measured:** removing post-before-pre depression did not make learned detectors more robust to missing spikes here; both kept about 12 spare strong inputs. It did make learning succeed more often (17/20 vs 11/20).
- **Measured:** the Brain Lab rule as written (equal-gain symmetric window, no per-spike weight loss) does not learn this task at all; it runs away to all-maximum weights. This is a fact about the rule in isolation; the game adds other limits, which this test does not cover.
- **Hypothesis, not tested:** the paper's five-fold margin loss may need its exact neuron, rates or nearest-neighbour pairing; this toy differs in those details. Reading the full text before any further claim is required by the scan's own rule.
- **Decision:** no change to `game/sim.py` defaults and no change to `claims.tsv`. H053/H142 status unchanged.

## Reproduce

```text
python research/stdp_window_deletion.py           # held-out seeds 0-19, writes the CSV (~3 min)
python research/stdp_window_deletion.py dev       # dev seeds 100-104
```
