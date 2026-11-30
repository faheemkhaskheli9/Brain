# M0c goal coding and fair controls on independent families: results (WP2, 2026-11-30)

**Exploratory, development seeds 101–110. HOLD M1–M8; claims.tsv unchanged.** Executes the [preregistration](m0c-goal-coding-protocol-2026-11-30.md) without amendment.

**Provenance.**

- Command: `node game/world/goal_coding_protocol.mjs --out research/results/m0c-goal-coding-10seed-2026-11-30.json` (defaults: 100,000 decisions, ×3 training deadline, 24 pairs, 4 repeats, `fanin`), Node 22, local container.
- Started at the preregistration commit `513acd5`. The raw `commit` field reads `75771be`, because the result writer records HEAD at write time. Commits made during the run touched only tests, docs and the WP3 analyzer; no module imported by the protocol changed (`git diff 513acd5 75771be -- game/world/` lists only two new test files).
- Raw data: [brain-result/1](results/m0c-goal-coding-10seed-2026-11-30.json), 440 rows, 0 errors. Analysis by [analyze_m0c_goal_coding.py](analyze_m0c_goal_coding.py): [analysis](results/m0c-goal-coding-analysis-2026-11-30.json).

## Results at each learner's dev-selected value (mean of 10 seeds)

| Arm | Selected | Train delivery rate | Dev | Scattered | Barrier | Heldout − 0.5 (scattered / barrier) |
|---|---|---:|---:|---:|---:|---|
| brain-absolute | η 0.001 (all η tie at 0) | 0.04% | 0.000 | 0.000 | 0.000 | −0.500 / −0.500 |
| brain-relative | η 0.001 (tie) | 0.03% | 0.000 | 0.000 | 0.000 | −0.500 / −0.500 |
| brain-blind | η 0.001 (tie) | 0.04% | 0.000 | 0.000 | 0.000 | −0.500 / −0.500 |
| q-absolute | α 0.8 | 7.6% | 0.032 | 0.005 | 0.000 | −0.495 / −0.500 |
| q-relative | α 0.05 | 51.4% | 0.369 | **0.132** | **0.080** | −0.368 [−0.387, −0.347] / −0.420 [−0.446, −0.393] |
| ac-absolute | LR 0.01 | 0.8% | 0.007 | 0.005 | 0.005 | −0.495 / −0.495 |
| ac-relative | LR 0.01 | 0.8% | 0.013 | 0.004 | 0.021 | −0.496 / −0.479 |
| random | – | – | 0.000 | 0.000 | 0.000 | −0.500 / −0.500 |
| heuristic (reference) | – | – | 1.000 | 0.917 | 0.871 | +0.417 / +0.371 |

Train delivery rate is the share of training episodes that delivered, under the ×3 training deadline.

Secondary contrasts (heldout mean, paired by seed):

- brain-relative − brain-absolute = 0.000. Both are 0 everywhere.
- Candidate (brain-absolute) − strongest control (q-relative) = −0.106, CI [−0.118, −0.093].

## Findings

1. **No learner reaches the goal-blind ceiling on any unseen family.** The best is tabular Q with an engineered target-offset key: 13.2% scattered and 8.0% barrier, against the 50% that a goal-blind policy could reach in principle. The ceiling is an upper bound for blind policies, not a level they achieve: random is 0%. The public heuristic shows the families are solvable from public information (87–92%).
2. **The backprop-free Brain gets essentially no reward on this family.** In 100,000 decisions it delivered in 0.03–0.04% of training episodes, at every η in the grid and with every goal coding. Its frozen score is 0 on every split, including the training layouts. The relational goal adapter cannot help a learner that never receives the terminal reward, so WP2 cannot test the coding question for Brain.
3. **The backprop actor-critic also fails** (≤ 2% heldout). Tabular Q with an absolute key learns some training layouts (7.6%) but does not transfer (≤ 0.5%). Only the engineered relative key gives any transfer.
4. **The seed-111 pilot overstated the controls.** q-relative there reached 49% dev and 25%/13% heldout at α 0.2. Over the 10 tuning seeds its dev-best α 0.05 gives 37% dev and 13%/8% heldout.

## Decision (blueprint v1.2 section D)

- The branch is **"No public-information learner transfers → repair the task family before touching the learner."**
- For Brain the stronger statement holds: it does not learn the training family at all within the dev budget. This is an exploration and sparse-reward failure on random open layouts with tight deadlines. The one-drop 5×5 family of Rounds 29–31, where Brain does learn, has a fixed start and item.
- WP3 runs as preregistered: candidate brain-absolute@0.001 (a tie at 0, so the rule's tie-break applies), control q-relative@0.05. The expected outcome is HOLD.
- Next falsifier, not run here: a curriculum on the same generator (item next to start, then wider), equal for all arms and fixed before any sealed access, to separate "cannot explore" from "cannot generalise".
