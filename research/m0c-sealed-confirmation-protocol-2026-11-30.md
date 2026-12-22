# M0c sealed two-family confirmation: protocol (WP3, 2026-11-30)

**Preregistration, committed with the sealed manifest before any WP3 training.** Blueprint [v1.2](agi-execution-blueprint-v1.2-2026-11-30.md) WP3. Backlog [#112](https://github.com/faheemkhaskheli9/Brain/issues/112), [#154](https://github.com/faheemkhaskheli9/Brain/issues/154).

## Sealed families (new generator)

- [stateful_sealed_families.mjs](../game/world/stateful_sealed_families.mjs) adds two layout classes not produced by the #216 generator:
  - **rooms:** two crossing wall lines make four rooms. Three wall segments get one door each; the fourth is closed.
  - **maze:** a random spanning tree over a 3×3 node lattice with pillars at the odd-odd cells. With probability 1/2 one extra edge opens.
- Pairing, deadline and dynamics are reused unchanged: `pairedTasks` (counterfactual goals with exclusive first carrying moves), shortest route + 2, and one-drop. Any layout identical to one in the seed's #216 suite is rejected.
- 24 pairs per family per seed, seeds 1–20. Family hashes and the generator's SHA-256 are committed in [the sealed manifest](results/m0c-sealed-families-manifest-2026-11-30.json). `sealedSuite()` throws if regeneration differs, and the analyzer rejects rows whose recorded hashes differ from the manifest.
- Sealing check before this registration: the public heuristic solved 77% (rooms) and 75% (maze) on seed 1, and goal-blind random 0%. This was a solvability check only; no learner was run on these families.

## Frozen configuration

From the WP2 analysis, without re-tuning:

- **candidate:** the Brain arm with the higher mean heldout success, at its dev-selected η, with `GAINS.stepNorm = "fanin"`.
- **control:** the strongest non-Brain learner, at its dev-selected value.
- Training budget, ×3 training-deadline stretch, 24 pairs and 4 scoring repeats are copied from the WP2 configuration.
- Each seed trains on its own #216 open train layouts and is scored frozen on its sealed rooms and maze families. Random (legal, blind) and the public heuristic are run as references.

Script: [sealed_confirmation.mjs](../game/world/sealed_confirmation.mjs). Analyzer: [analyze_m0c_sealed.py](analyze_m0c_sealed.py).

## Primary contrasts (two, Holm at 0.05)

Outcome: per-seed mean success over the two sealed families. Exact paired sign-flip test on the 1/384 episode grid, with seed-bootstrap 95% CIs.

- **P1:** candidate − control
- **P2:** candidate − 0.5 (goal-blind ceiling)

**PASS** requires both of:

- Holm p < 0.05 with a positive effect for P1 and for P2
- in **each** family, candidate − control ≥ +0.10 with a bootstrap CI lower bound > 0

Anything else is **HOLD**. Retention: the default Brain World learner is unchanged by v1.2, so `continual_guard.py` must still pass. Training-split success is reported as in-distribution reference.

## Rules

- No optional stopping: 20 seeds, fixed before the run.
- All error rows are kept and score 0.
- No re-tuning after the sealed results are opened. A changed protocol needs a new version and new sealed families.
- claims.tsv changes only on PASS.
