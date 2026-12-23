# M0c width-independent step normaliser: results (WP1, 2026-11-30)

**Exploratory, development seeds only. HOLD M1–M8; claims.tsv unchanged.** Executes the [preregistration](m0c-step-norm-protocol-2026-11-30.md) without amendment.

**Provenance.**

- Command: `node game/world/step_norm_protocol.mjs --out research/results/m0c-step-norm-windows-2026-11-30.json`, Node 22, local container.
- Run at commit `35e1ed1` (the preregistration commit). Files added to the tree during the run were not imported by the protocol.
- Raw data: [brain-result/1](results/m0c-step-norm-windows-2026-11-30.json). Analysis recomputed by [analyze_m0c_step_norm.py](analyze_m0c_step_norm.py): [analysis](results/m0c-step-norm-analysis-2026-11-30.json).
- 600 rows: 2 modes × 3 arms × 10 η × 10 dev seeds. 185 diverged; they are kept and score 0.

## Dev success by η (mean of 10 seeds / diverged seeds)

| Mode:arm | 0.002 | 0.004 | 0.008 | 0.016 | 0.032 | 0.064 | 0.128 | 0.256 |
|---|---|---|---|---|---|---|---|---|
| fixed:native | 0.22/0 | **0.44**/0 | 0.32/1 | 0/7 | 0/6 | 0/6 | 0/10 | 0/10 |
| fixed:trace-one-step | 0.09/0 | 0.34/0 | **0.41**/0 | 0.41/0 | 0.10/0 | 0/7 | 0/8 | 0/9 |
| fixed:no-hidden | 0.02/0 | 0.03/0 | 0.03/0 | 0.11/0 | 0.39/0 | **0.56**/0 | 0/10 | 0/10 |
| fanin:native | 0.06/0 | 0.26/0 | **0.55**/0 | 0.24/1 | 0/5 | 0/4 | 0/6 | 0/9 |
| fanin:trace-one-step | 0.04/0 | 0.11/0 | 0.41/0 | **0.51**/0 | 0.49/0 | 0/1 | 0/5 | 0/7 |
| fanin:no-hidden | 0.01/0 | 0.03/0 | 0.03/0 | 0.03/0 | 0.12/0 | 0.38/0 | **0.58**/0 | 0.07/7 |

η 0.001 is below 0.05 for every arm, and η 0.512 diverges on 7–10 seeds for every arm.

## Preregistered outcome

| Arm | Chosen mode | Best η | Usable window | Exit |
|---|---|---|---|---|
| native | fanin | 0.008 (0.55) | [0.008] (1 point) | **NEGATIVE** |
| trace-one-step | fanin | 0.016 (0.51) | [0.008, 0.032] (3 points) | PASS |
| no-hidden | fanin | 0.128 (0.58) | [0.064, 0.128] (2 points) | PASS |

`fanin` is chosen for every arm. For native the two modes have equal width (1), so the higher best score decides (0.55 vs 0.44). For the other arms both modes have equal width and `fanin` scores higher.

## Findings

1. **Native Brain has no usable step range two grid points wide** under either normaliser. It fails narrowly under `fanin`: η 0.004 scored 0.26 against a cutoff of 0.275, and η 0.016 had one diverged seed. Doubling η from the best point either halves success or starts divergence. This repeats Round 31's narrow-window finding with a normaliser built into Brain.
2. **Eligibility traces are what makes native's window narrow.** Trace-one-step has the widest window in both modes (3 points), and its range at η ≥ 0.016 holds where native's collapses. This agrees with Rounds 28 and 31: the λ = 0.85 trace hurts at larger steps.
3. **`fanin` removes the width confound without collapsing to `fixed`.** With hidden units on (native, trace-one-step) the best η is similar in both modes. With hidden units off, `fanin` moves the best η up one grid point, because the divisor now reflects mean activity rather than total |h|². Peak scores are ≥ `fixed` for every arm.
4. **No-hidden reaches the highest dev score (0.58)**, but only at η 0.064–0.128, one point below divergence. This agrees with Round 31.

## Decision

- `GAINS.stepNorm = "fanin"` is the Brain setting for WP2 (the mode chosen for native, as preregistered). WP2 re-tunes η on its own family.
- The native NEGATIVE stays on record. No promotion claim; Brain World default unchanged.
- Implication for WP2: native Brain's step must be tuned per family, and its stability margin is about one doubling.
