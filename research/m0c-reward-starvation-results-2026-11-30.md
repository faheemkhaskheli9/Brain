# M0c reward starvation: results (v1.3 WP1, 2026-11-30)

**Diagnostic on development seeds 101–110. Exit PASS. M0 is still open; HOLD M1–M8; claims.tsv is unchanged.** This executes the [preregistration](m0c-reward-starvation-protocol-2026-11-30.md) without amendment.

## Provenance

- **Command:** `node game/world/reward_starvation_protocol.mjs --jobs 4 --out research/results/m0c-reward-starvation-10seed-2026-11-30.json`. Defaults were 50,000 decisions, 24 pairs, 4 repeats and `fanin`, on Node 22.23.5 in a local container. The run was started at 19:37:39 UTC, right after the preregistration commit `338b7da`, and took 5,415 s.
- **Recorded commit:** the raw `commit` field reads `b04fd53`, because the writer records HEAD at write time.
- **Commits during the run:** they only added new files (the WP2 and WP3 modules, the sealed v13 families and their tests), plus fail-closed integrity checks in the analyzer. No module imported by the protocol changed. `git diff 338b7da b04fd53 -- game/world/` shows additions only.
- **Raw data:** [brain-result/1](results/m0c-reward-starvation-10seed-2026-11-30.json), 3,360 rows, 0 errors.
- **Analysis:** [analyze_m0c_reward_starvation.py](analyze_m0c_reward_starvation.py) produced [the analysis file](results/m0c-reward-starvation-analysis-2026-11-30.json). It is pinned in [m0_evidence_guard.py](m0_evidence_guard.py).

## Results

The first table shows every Brain variant at its η, on the d1-g1 cell (item and goal one step away), across the four training-deadline stretches. Each entry is frozen completion at the fixture deadline / training delivery rate, averaged over 10 seeds.

| Variant @ η | ×1 | ×3 | ×6 | ×12 |
|---|---|---|---|---|
| native@0.004 | 0.044 / 0.017 | 0.067 / 0.075 | 0.056 / 0.120 | 0.039 / 0.119 |
| native@0.008 | 0.178 / 0.052 | 0.205 / 0.212 | 0.130 / 0.234 | 0.107 / 0.306 |
| native@0.016 | **0.349** / 0.147 | 0.160 / 0.160 | 0.104 / 0.182 | 0.085 / 0.219 |
| trace-one-step@0.008 | 0.073 / 0.032 | 0.119 / 0.122 | 0.085 / 0.132 | 0.042 / 0.108 |
| trace-one-step@0.016 | 0.232 / 0.101 | 0.248 / 0.233 | 0.165 / 0.249 | 0.094 / 0.236 |
| trace-one-step@0.032 | **0.417** / 0.188 | **0.402** / 0.390 | 0.232 / 0.310 | 0.215 / 0.418 |

The second table counts, for each variant, how many of its 48 units (12 cells × 4 stretches) fall in each class.

| Variant @ η | learns | partial | credit-limited | no-reward |
|---|---:|---:|---:|---:|
| native@0.004 | 0 | 11 | 36 | 1 |
| native@0.008 | 0 | 16 | 31 | 1 |
| native@0.016 | 1 | 13 | 33 | 1 |
| trace-one-step@0.008 | 0 | 15 | 32 | 1 |
| trace-one-step@0.016 | 0 | 24 | 23 | 1 |
| trace-one-step@0.032 | 2 | 21 | 24 | 1 |

Random scores at most 0.0016 frozen in any unit.

On the final cell (dopen-gopen, open item and goal distance at ×1), the chosen variant and random each delivered once in 50,000 decisions per seed across the 10 seeds.

## Findings

1. **Reward starvation is real at the fixture deadline.** On the open cells at ×1, Brain and random both deliver in ≤ 0.02% of episodes. Here, as in v1.2 WP2, Brain cannot learn what it never experiences.
2. **Brain learns only when the item and the goal are one step away.**
   - d1-g1 is the only learning cell. The chosen variant reaches 0.42 at ×1 and 0.40 at ×3.
   - Every cell with distance ≥ 2 stays below 0.07 frozen at every stretch. This holds even at ×12, where training delivers 2–17% of episodes.
   - Most of those units are "partial" (Brain delivers more than random) or "credit-limited" (random delivers, Brain does not convert it).
   - Receiving more reward on longer routes does not turn into a frozen policy. That points to credit assignment over more than one or two steps, not only to exploration.
3. **Longer training deadlines hurt frozen completion on d1-g1**, even though they raise training delivery (for example 0.42 → 0.22 from ×1 to ×12). Slack during training does not transfer to the tight fixture deadline.
4. **Trace-one-step beats native at matched η and wins selection:** 2 learning units against 1. The top of each η grid was best, so the grids may be too narrow. This is not re-tuned here.
5. **Caveat on "learns".** 0.42 is below the 0.5 goal-blind ceiling. On d1-g1 a goal-blind policy could in principle reach 0.5, so this is reward acquisition. It does not yet show goal conditioning. The WP2 gate tests the conditioning question: dev above brain-blind.

## Decision (preregistered)

- **Exit PASS.** Variant trace-one-step, η 0.032, stretch ×1. A tie with ×3 on learning-cell count went to the smaller stretch.
- **Frozen WP2 schedule:** d1-g1 (share 0.5), then dopen-gopen (share 0.5).
- **WP2 runs as preregistered.** The finding that d ≥ 2 is credit-limited makes a WP2 gate failure (branch D1) a live outcome.
