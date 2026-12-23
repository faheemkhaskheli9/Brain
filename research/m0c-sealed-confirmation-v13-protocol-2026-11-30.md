# M0c fresh sealed confirmation: protocol (v1.3 WP3, 2026-11-30)

**Preregistration, committed before the WP1 and WP2 results existed. It runs only if the [WP2 gate](m0c-curriculum-gate-protocol-2026-11-30.md) is PASS. Otherwise the sealed families stay closed.** Plan: [blueprint v1.3](agi-execution-blueprint-v1.3-2026-11-30.md), section C WP3.

## Sealed families

[stateful_sealed_families_v13.mjs](../game/world/stateful_sealed_families_v13.mjs) builds 24 pairs per family per seed, for seeds 1–20. The hashes were committed in 84e3357, in [the manifest](results/m0c-sealed-families-v13-manifest-2026-11-30.json), before any v1.3 WP2 training.

| Family | Description |
| --- | --- |
| comb (S1) | A new topology: a full open spine row or column, with 2–3 non-adjacent perpendicular teeth. |
| rooms2 (S2) | The v1.2 rooms generator with a new seed salt. Its independence is weaker, because v1.2 rooms has been opened. |

Layouts that coincide with a seed's #216 or v1.2 sealed layouts are rejected. Tests score only unsealed seed 99.

## Run

Command:

```
node game/world/sealed_confirmation_v13.mjs --wp2-analysis research/results/m0c-curriculum-gate-analysis-2026-11-30.json --wp2-result research/results/m0c-curriculum-gate-10seed-2026-11-30.json --out research/results/m0c-sealed-confirmation-v13-20seed-2026-11-30.json
```

The following are taken from the frozen WP2 analysis and record, and nothing is re-tuned:

- the candidate and its η
- the strongest control and its value
- the curriculum schedule, with its hash re-checked
- the budget, count and repeats

Arms are the candidate, the control, random and heuristic, on seeds 1–20 with no optional stopping. The v1.2 rooms and maze families are scored as a regression reference only.

## Decision: [analyze_m0c_sealed_v13.py](analyze_m0c_sealed_v13.py)

The v1.2 rule is unchanged:

- **Primaries.** Exact paired sign-flip tests, Holm-corrected over 2:
  - P1: candidate − control, on the heldout mean of comb and rooms2
  - P2: candidate − 0.5 goal-blind ceiling, on the same outcome
- **PASS** requires all of:
  - both Holm p < 0.05, with positive effects
  - candidate − control ≥ +0.10 in each family, with a seed-bootstrap 95% CI lower bound > 0
  - `continual_guard.py` still passing
- Anything else is **HOLD**.

The analyzer refuses a record without a WP2 gate PASS, or with a learner row that departed from the schedule.
