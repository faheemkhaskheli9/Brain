# M0c width-independent step normaliser: protocol (WP1, 2026-11-30)

**Preregistration, committed before the run.** Blueprint [v1.2](agi-execution-blueprint-v1.2-2026-11-30.md) WP1, blocker G01/G02. Backlog [#112](https://github.com/faheemkhaskheli9/Brain/issues/112), [#65](https://github.com/faheemkhaskheli9/Brain/issues/65).

## Problem

`Brain.learn` and `Brain.sleep` divide lrP and lrV by `1 + hh`, a running mean of |h|² over all features ([brain.js](../game/world/brain.js)). The per-weight step therefore shrinks as hidden width or activity grows (Round 27). Rounds 29–31 worked around this from outside with `matchedLearn`, and found narrow usable step ranges (82/200 selection rows diverged in Round 31).

## Change (code)

- `GAINS.stepNorm`: `"legacy"` (default, bit-identical), `"fixed"` (divisor 1; per-weight step = lr) and `"fanin"` (divisor 1 + mean h² over the active, nonzero features of the sample being updated). `sleep` uses the same rule; under `fanin` each replayed sample gets its own divisor.
- `fanin` is independent of the number of units and of silent units, and still adapts to activity amplitude. Its divisor is ≥ 1, so the applied step is never above lr.
- Tests: [test_step_norm.mjs](../game/world/test_step_norm.mjs) checks the exact update per mode, width independence on synthetic features, zero and high activity, GAINS restoration on exceptions, finite sleep under every mode, and that `fixed` matches the external `matchedLearn` rescaling (max |ΔP| < 1e-4 after 300 decisions).

## Protocol

- Script: [step_norm_protocol.mjs](../game/world/step_norm_protocol.mjs). One-drop family, **development goals only**, development seeds 101–110. No evaluation seed (1–20) or heldout goal is used.
- Modes `fixed`, `fanin`. Arms native, trace-one-step and no-hidden. η grid 0.001–0.512 (10 doubling points). 8,000 exact training decisions, 12 frozen common-random-number repeats per dev goal.
- Diverged rows (nonfinite TD error) are kept and score 0.

## Preregistered rules

1. Per arm and mode: best η = highest mean dev success (ties go to the smaller η).
2. Usable window = contiguous grid points around the best η with **zero diverged seeds**, mean dev success ≥ half the best and > 0. The plan's "< 10% divergence" becomes 0/10 seeds.
3. Per arm, the chosen mode is the one with the wider window, then higher best dev, then `fixed`.
4. Exit per arm: **PASS** if the chosen window has ≥ 2 grid points, otherwise **NEGATIVE**. Either outcome is recorded; neither is a promotion claim.
5. WP2 inherits the chosen *mode* and re-tunes η on its own development split; this WP fixes no η for other families.

## Known limits (stated in advance)

- Dev success is in-sample selection; it says nothing about transfer.
- `fanin` and `fixed` may differ only by a near-constant factor on this family, in which case they shift the grid without changing window width.
- A window that touches the grid edge (0.001 or 0.512) is reported as such.
