# Brain World sweeps re-run as brain-result/1 (#131, 2026-11-30)

**Archival re-run on current code, seeds 1–10. Not a new mechanism claim; claims.tsv unchanged.** Blueprint [v1.2](agi-execution-blueprint-v1.2-2026-11-30.md) WP4, issue [#131](https://github.com/faheemkhaskheli9/Brain/issues/131).

**Provenance.**

- Workflow [brain-result-sweeps.yml](../.github/workflows/brain-result-sweeps.yml), one job per sweep: `node game/world/sweep.mjs 1 … 10 --arms … --jobs 4 --out …`.
- Run 46463444228 (PR #219 merge ref `c1d383b`, head `1dbaa24`). Each file was extracted from the job log (gzip+base64 lines) because artifact downloads are blocked in this environment.
- An earlier independent run of the same code (46458208908) printed **identical** per-arm summary lines for all five sweeps.
- Files: [sleep](results/sweep-sleep-2026-11-30.json), [k-WTA](results/sweep-kwta-2026-11-30.json), [timeout](results/sweep-timeout-2026-11-30.json), [orient](results/sweep-orient-2026-11-30.json), [synaptic intelligence](results/sweep-si-2026-11-30.json). All pass `result_schema.py --check`; timeouts are kept.
- These are re-runs on the code of 2026-11-30, **not** reproductions of the earlier README numbers measured on older code. Where they differ, the README section and this file are both kept.

## Summary (means over seeds that graduated; total = episodes to graduate)

| Sweep | Arm | Status | Total | Kept grasp / listen / read / write |
|---|---|---|---:|---|
| baseline | rehearse30 | 9 ok, 1 timeout | 16,515 | 0.87 / 0.70 / 0.59 / 0.65 |
| sleep (#64) | rehearse10+sleep | 10 ok | 13,894 | 0.78 / 0.62 / 0.48 / 0.64 |
| | rehearse0+sleep | 9 ok, 1 timeout | 13,616 | 0.72 / 0.60 / 0.47 / 0.70 |
| | rehearse10+sleepActor | 9 ok, 1 timeout | 9,977 | 0.81 / 0.61 / 0.53 / 0.70 |
| | rehearse0+sleepActor | 10 ok | 8,479 | 0.76 / 0.61 / 0.50 / 0.68 |
| k-WTA (#82) | kwta20 | 9 ok, 1 timeout | 14,682 | 0.90 / 0.65 / 0.58 / 0.65 |
| | kwta35 | 9 ok, 1 timeout | 14,805 | 0.89 / 0.66 / 0.59 / 0.67 |
| | kwta50 | 9 ok, 1 timeout | 14,921 | 0.88 / 0.65 / 0.55 / 0.68 |
| timeout (#54) | timeoutSense | 10 ok | 19,279 | 0.86 / 0.67 / 0.55 / 0.66 |
| | timeoutBootstrap | 9 ok, 1 timeout | 20,538 | 0.87 / 0.70 / 0.53 / 0.63 |
| orient (#83) | orient | **10 timeouts** | – | – |
| | sleepActor30 | 10 ok | 19,045 | 0.86 / 0.67 / 0.47 / 0.68 |
| | orient+sleepActor30 | 5 ok, 5 timeouts | 30,482 | 0.97 / 0.55 / 0.48 / 0.63 |

Synaptic intelligence (#56), phase B: a sixth skill (copy) is learned after a save and load. The phase-A rows of `copy` are identical to `rehearse30`, as expected.

| Arm | Status | Copy learned | Old-skill drop after copy (grasp / listen / read / write) |
|---|---|---|---|
| copy | 9 ok, 1 timeout | 7/9 | −0.01 / 0.00 / −0.03 / 0.00 |
| copy+si | 7 ok, 3 timeouts | 7/7 | 0.00 / 0.00 / 0.00 / −0.01 |
| copy15 | 9 ok, 1 timeout | 9/9 | −0.02 / 0.01 / 0.00 / −0.02 |
| copy15+si | 6 ok, 4 timeouts | 5/6 | 0.02 / 0.01 / −0.01 / 0.03 |

## Observations (descriptive, paired p from `result_schema.py` where stated)

- **Sleep replay:** fewer episodes to graduate, but at a retention cost.
  - Actor sleep cuts total episodes against rehearse30 (rehearse0+sleepActor −8,081, p 0.004, n 9).
  - Critic-only sleep at 10% rehearsal lowers kept grasp (−0.087, p 0.004) and listen (−0.082, p 0.004).
- **k-WTA:** no measurable change from rehearse30 at 20/35/50 active units (all-stages p ≥ 0.33).
- **Timeout bootstrapping:** no gain. Both variants take more episodes (not significant).
- **Orienting reflex:** fails to graduate on 10/10 seeds alone, and on 5/10 with actor sleep. This matches the README's "listen not learned" negative.
- **SI:** adds timeouts (3–4 of 10). Forgetting of old skills after learning copy is already ≈ 0 without SI on this code, so SI has no retention benefit to show here.

## Status

#131's five missing sweeps now have archived brain-result/1 files. The README's older per-section numbers stay as they are; this note records the current-code values next to them.
