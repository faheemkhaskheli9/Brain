# Brain research execution blueprint v1.4: credit assignment before transfer

Date: 2026-12-08. Status: **proposed; not executed or preregistered as an experiment yet**.
Baseline: main 0739f5f; pending PR #219 head d4947739f92831f432f8e28e6c719659e4d8679e. Depends on [v1.3](agi-execution-blueprint-v1.3-2026-11-30.md), its v1.1 contract and evidence guard. Continue #112/#208/#150/#152/#153/#154 under #120/#136; no duplicate issue. M0 open, M1–M8 HOLD. Do not change production defaults or claims.tsv.

## Evidence and diagnosis
- v1.3 rounds 40–42: frozen one-step completion 0.42; longer distances <0.07 despite rewards under stretched deadlines. Fixed equal curriculum raised open-family training delivery from 0.03% to 15%, but candidate frozen train completion 0.201 < 0.25; q-relative 0.90. Relative candidate vs blind dev +0.094 CI [0.067, 0.118]. No heldout arm exceeded 0.5. WP3 not run; comb/rooms2 remain sealed. These are **pending PR evidence**, not main results and not independently rerun here.
- #208 identical-transition harness: native 11.7%, ablations 1.7–2.5%, p 0.06–0.13: inconclusive, one fixed task. #152 prioritized replay negative on its retention endpoint; do not simply rebrand it.
- Code inspected at PR head: game/world/brain.js act() accumulates actor/critic traces with gamma*lambda; learn() applies TD error; legacy step normalization default. curriculum_protocol.mjs enforces exact decision count per stage. Diagnosis D2 is supported as a learner-side bottleneck, but delayed credit, representation, exploration and update instability are not uniquely separated.
- Research rationale, not biological validation: Izhikevich 2007, distal reward model, https://doi.org/10.1093/cercor/bhl152 ; Schaul et al. 2016, prioritized replay, https://arxiv.org/abs/1511.05952 ; Sutton/Barto 2018, eligibility traces, https://mitpress.ublish.com/book/reinforcement-learning-an-introduction-2 . None proves the proposed Brain rule or its biological plausibility.

## WP0 — integration and evidence
Review PR #219 code, CI/check, evidence guards and artifact size; do not merge without required review/green checks. Rebase this stacked plan after integration if needed. Pin baseline, reproduce v1.3 gate and #208 identical-transition regression from clean checkout. Check exact counts, behavior probabilities, termination vs truncation, RNG, trace resets and checkpoint compatibility. If evidence cannot be reproduced, stop and repair. Commit protocol, seed lists, thresholds and analyzer before running each package.

## WP1 — isolate causal credit failure (dev only)
Reuse stateful_replay_td.mjs and #208 fixtures. Make independent paired logs from random and fixed predeclared behavior policies, covering balanced goal pairs, delays 1/2/4/8/16, successful and failed episodes; include sparse versus dense diagnostics, with no dense training signal in the main task. Record observed state/action/legal mask/reward/next state/terminal/truncation/behavior probability and complete episode boundaries. Hash logs; same initial weights, order and trajectories for all arms. Never add oracle actions or future information to online inputs. Report visitation/reward incidence, critic error, action probability change at responsible versus distractor steps, trace norm, divergence, frozen completion. A short exact chain with a known optimal action is diagnostic only, not evidence of transfer. Validate bit-identical legacy replay, no trace carry across episodes, zero-reward and reward-shuffle controls; on-policy or importance-corrected off-policy learning must be clearly separated.

## WP2 — backprop-free mechanism screen
Hypothesis: longer-lived bounded traces or replay of rare observed rewards improve delayed credit under equal update and environment budgets.
A. Current trace-one-step/fanin (v1.3 reference).
B. Native fixed eligibility trace, lambda grid 0.0, 0.5, 0.9, 0.99.
C. Bounded mixture of two traces (short/long), with fixed mixing vs an adaptive gate based solely on previous observed inter-reward intervals; cold-start and maximum memory fixed. Normalize effective update magnitudes and tune step sizes equally.
D. Uniform episode replay versus rare-reward episode replay with a fixed uniform mixture. First critic-only replay; if actor replay is tested, record behavior probability and correct policy mismatch (clipped ratio, bias/variance sensitivity); never treat logged actions as on-policy. Recompute activations, preserve ordering within episodes, no fictitious reward, no cross-episode traces. Match replay transitions, updates, buffer capacity and byte budgets. Reward-shuffled priorities and replay-off/update-matched controls. Test trace and replay separately before a combined arm.
E. Fair tabular q-relative and existing shared conventional actor-critic controls (separately labelled); heuristic/oracle only as diagnostic upper bounds.
Use fresh dev seeds 201–210, no sealed generators or evaluation data in memory. Maximum 12 predeclared configuration trials per learner family, 50k decisions per WP1/2 online pilot, at most 50k additional replay updates per arm; replay comparisons match total update count. A no-replay arm with fewer updates is descriptive only; report decision and compute budgets separately. Fix the final candidate by dev mean frozen completion and tie-break by lower cost, with no extra grid after results. Proceed only if paired improvement on long-delay diagnostics is >= 0.10 absolute and 95% CI lower bound > 0 vs best fixed-trace reference, no divergence or leakage; nulls stop WP3. Diagnostic threshold is a project choice, not prior evidence. Use seed as statistical unit, Holm for multiple confirmatory comparisons, retain all failures as zero.

## WP3 — repeat v1.3 learnability gate
Reuse curriculum_protocol.mjs and its d1-g1 -> dopen-gopen fixed schedule, identical for all learners. 100k decisions per seed incl curriculum; equal replay/update/memory caps from WP2 scaled to max 100k extra updates. Select on dev; validate on 10 new independent nonsealed validation seeds 301–310, train and dev layouts disjoint, score at fixture deadline and x3 secondarily. Require frozen train completion >=0.25 AND candidate > its own goal-blind arm with paired CI lower bound >0 (unchanged gate), PLUS >=0.10 absolute over matched v1.3 reference with CI lower bound >0, continual retention non-inferiority >-0.05 with lower bound above margin. Report raw delivery, long-delay success, repeated failures, update counts, wall time, bytes, old skills. If fails: no sealed run. Diagnose representation aliasing or exploration using controlled nonsealed diagnostics; do not indefinitely tune or lower thresholds.

## WP4 — sealed transfer confirmation (conditional)
Preserve comb/rooms2 hashes from v1.3; never inspect their contents during tuning. Verify independence and near-duplicate leakage (canonical layout/topology signatures and goal pairing, not only exact keys). If compromised, declare invalid and preregister new independent families before tuning. On fixed candidate after WP3 passes, run 20 paired seeds with equal per-arm budgets, no optional stopping, all failures included. Require each family >=+0.10 over strongest non-oracle control with paired CI lower bound >0, AND positive superiority to goal-blind ceiling 0.5 (paired/seed-level CI lower bound >0); Holm across primary family contrasts; retention lower bound >-0.05; exact reproducibility and cost reporting. Preserve v1.1 snapshot contract. Any failure is HOLD. Opened sets become regression-only.

## WP5 — audit, reporting and decision
Extend m0_evidence_guard.py with log hashes, behavior probability, replay/update counts, buffer caps, all-seed rows, schedule, frozen-scoring snapshots and sealed hashes. Add mutation tests for shuffled reward labels, dropped failures, trace bleed, unequal update budgets, altered probability and leaks. Store brain-result/1, analysis, source commit, commands, CI logs, raw configs and negative results; update research/implementation-status.md, dashboard, hypothesis register, review ledger and only supported claims. Run ruff check ., python build_index.py, python run_code_blocks.py, python research/check_claims.py, python research/continual_guard.py, python research/m0_evidence_guard.py and relevant Node/Python/browser CI tests. Cap each WP to one evidence workflow or three CPU hours; report incomplete runs, not fabricated results. No M0 close unless all transfer and audit gates pass.

## After M0 (existing roadmap, not new parallel work)
M1: verified failure/correction retrieval (#150/#114); compare relevant/shuffled/off memory and stale/reversal cases.
M2: learned options/skill composition (#112); unseen sequences vs scratch and flat baseline, include training cost.
M3: retention/consolidation (#152/#154); task streams, frozen snapshots and capped memory.
M4: learned sparse features/structural plasticity (#65); matched capacity and pruning/growth costs.
M5: learned local forward model and bounded planning (#113/#115); equal search budgets, rollout error, uncertainty.
M6: richer multimodal representations (#94/#65); heldout cross-modal tasks.
M7: valid creative recombination (#110/#111); independent validator, novelty only among valid outputs.
M8: ecosystem integration (#116/#95); changing resources and environments, agent and group outcomes. Follow v1.1's actual milestone definitions/order; this capability map does not supersede it.

## Adversarial review
1. Curriculum success may be engineered and not autonomous: label and later test unshaped exploration.
2. Long traces amplify distractors/variance: fixed and shuffled controls, bounded norms, delayed-action diagnostics.
3. Replay might just spend more compute or memorize paths: matched updates/bytes, log provenance, fresh validation, retention and sealed tests.
4. Off-policy actor replay may invalidate gradient-like update: critic-only first, probability corrections and explicit bias sensitivity; no claim of exact correction when clipped.
5. Averages may hide failures: paired seeds, all rows, uncertainty, failure rates, no optional stopping.
6. Relative goal encoding is engineered; compare blind and absolute, do not call adapter learned abstraction.
7. The 0.5 ceiling depends on paired task assumptions; verify with goal-blind policy and task construction.
8. PR #219 contains unmerged results and a large diff; no claim of independently verified CI or experiments. Draft stacked PR only, no learner modification.

Decision: focus on D2/WP0–WP2; do not add architecture or open sealed evaluations until gates pass. Thresholds, caps, fresh seeds and mechanism choices proposed by this review; lock before execution and record any revisions.
