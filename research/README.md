
- [Literature scan 2026-12-22](literature-scan-2026-12-22.md): abstract-level review of ~35 new AGI, agent and brain papers mapped to existing hypotheses; one cheap Brain Lab test (STDP window vs missing spikes, H053) and one replay test held until M0 closes. No claims, no status changes.
- [STDP window vs missing spikes results](stdp-window-deletion-results-2026-12-22.md): preregistered 20-seed toy test of the paper's robustness claim; refuted here (both learned windows survive one missing spike), but removing post-before-pre depression raised learning success 11/20 to 17/20, and the `game/sim.py` rule did not learn the task.

- [Closed-loop sparse reaching](closed-loop-reaching-pilot.md) ([10-seed outcomes](closed-loop-reaching-results-2026-11-12.md), including failed superiority criterion and reversal forgetting) — opt-in learned motor action through visual/S1 packets and the existing joint-body simulator; preregistered frozen transfer, reversal and delayed-feedback controls. **Toy task, not a human connectome.**

- [Sparse context memory](context-memory-pilot.md) ([ten-seed negative primary finding](context-memory-results-2026-11-12.md)) — two independently learned bounded synaptic checkpoint policies, reward-probe retrieval, source-task retention after motor reversal; preregistered controls and result schema. Not autonomous context discovery.

- [Online reward-based motor context](online-context-pilot.md) ([10-seed evaluation](online-context-results-2026-11-12.md)) — causal reward-triggered switching of stored sparse motor policies on one lived stream; no candidate resets or externally signaled change boundary during evaluation; fixed controls, cost and preregistration.

- [Continuous motor and delayed-reward pilot](continuous-motor-pilot.md) ([frozen 10-seed results and objective-mismatch finding](continuous-motor-results-2026-11-12.md)) — one persistent physical joint across target and motor-rule changes, three-action reward latency and eight matched policy-selection arms. This is a preregistered toy experiment, not a biologically accurate brain.
# research/

## Executing the Brain research program

- [Adversarial step-size review of the credit audit](m0c-credit-step-size-review-2026-11-23.md): exact reproduction; scaling lrP/lrV ×8 lifts three-action delivery 10% → 98.3% (in-sample), ablation ranking flips with step size, zero-feedback control is tautological; HOLD.
- [Own-step and wide-goal transfer results](m0c-own-step-transfer-results-2026-11-26.md): 20 seeds; at each arm's own dev step no-hidden beats native (−10.7 pp, Holm 0.035), so the hidden-layer claim reverses; eligibility not supported; 19 trained goals: native 63.3% vs 1/19 ceiling, but 21.4% on 5 interior heldout goals vs 1/5 ceiling (no transfer); HOLD.
- [Own-step and wide-goal transfer protocol (preregistration)](m0c-own-step-transfer-protocol-2026-11-26.md): each arm at its own dev-selected matched step on a grid extended to 0.512; 19 trained goals and 5 never-trained interior goals with goal-blind ceiling 1/5; 5 tests, Holm.
- [Matched-step one-drop credit results](m0c-matched-step-credit-results-2026-11-25.md): 20 seeds, dev-selected η 0.004; native 67.2% vs provable goal-blind ceiling 1/3 (goal use Holm-significant); heldout 8.8% vs 1/2 ceiling (no transfer); hidden layer helps only at matched per-weight step (no-hidden wins at its own η); eligibility step-size dependent; HOLD.
- [Matched-step one-drop credit protocol (preregistration)](m0c-matched-step-credit-protocol-2026-11-25.md): per-weight step matched across arms, η selected on dev only, terminal misplaced drop with common random numbers bounds goal-blind success at 1/k, 3 contrasts × 2 η, Holm.
- [Identical-transition replay results](m0c-identical-replay-results-2026-11-18.md): one logged native stream replayed into rule variants (forced actions, faithful-replay test); native 11.7%, ablations 1.7–2.5%, not significant; one fixed task.
- [Independent goal-pair fixtures and audit](m0c-independent-goal-pairs-results-2026-11-25.md): two held-out topologies, verified 50% goal-blind ceiling, and 87.5% / 90.0% public-heuristic completion. Learner transfer is unmeasured.
- [Frozen-step credit protocol results](m0c-frozen-step-credit-results-2026-11-24.md): dev-selected ×8; nothing learns at ×1; native 40% vs goal-masked 31.7% on trained goals (not significant), heldout +10.8 pp over goal-blind; trace-one-step and no-hidden beat native at ×8 (no-hidden step-confounded); no Holm-significant contrast; degenerate run-1 yoke preserved; HOLD.
- [Frozen-step credit protocol (preregistration)](m0c-frozen-step-credit-protocol-2026-11-24.md): step size selected on dev goals/seeds only, ablations at two step sizes, yoked-reward control, gain-input layout fix, varying and heldout goals; Holm-corrected paired contrasts.
- [Executed ten-seed native Brain credit study](m0c-sensory-credit-results-2026-11-18.md): 60 valid runs; two-step 97.5%, three-step 10%, removing prior eligibility traces 0%; independent transfer not shown, scientific HOLD.
- [M0c sensory-input and TD-credit adversarial diagnostic](m0c-sensory-credit-audit-2026-11-18.md): controlled direct-channel audit, frozen target counterfactual, goal masking, trace/critic ablations, short-task and zero-reward controls on the native backprop-free Brain; ten-seed evidence pending.
- [Executed ten-seed fixed-task learning diagnostic](m0c-fixed-calibration-results-2026-11-17.md): Brain 5% to 9.17% same-task delivery (paired gain CI includes zero); public-state Q reaches 100% on the repeated task, but not validated independent transfer. Raw data and uncertainty archived. **M1 HOLD.**
- [M0c fixed-geometry feedback/exploration calibration](m0c-fixed-calibration-protocol-2026-11-17.md): seven-arm same-task diagnosis with input representation, exploration, engineered feedback, negative controls and frozen learning checkpoints; 10-seed evidence pending.
- [Executed M0c ten-seed negative result and raw evidence](m0c-ten-seed-evidence-2026-11-17.md): 180 arm/seed records; Brain 0% physical heldout delivery on legacy and both obstacle-transfer directions; engineered heuristic 100%. **Exploratory, M1 still HOLD.**
- [M0c bidirectional structural stress and ten-seed evidence protocol](m0c-structural-transfer-protocol-2026-11-17.md): randomized starts, scattered-vs-divider topologies, offline feasibility accounting, reproducible ten-seed artifact workflow, paired CIs and explicit stop/go limits; no AGI claim.


- [Frozen exact-budget negative learning result (10 seeds)](https://github.com/faheemkhaskheli9/Brain/blob/fix/options-exact-decision-budget-20261112/research/stateful-options-exact-negative-2026-11-12.md): all non-oracle arms failed held-out tasks; full raw `brain-result/1` and gate saved in [Git archive](https://github.com/faheemkhaskheli9/Brain/blob/fix/options-exact-decision-budget-20261112/research/results/stateful-options-exact-2026-11-12.tar.br). Do not claim an option-transfer win.


- [M0c same-environment construction learnability controls](m0c-stateful-construction-controls-2026-11-17.md): six public-observation control arms, matched primitive actions, deduplicated structural fingerprints and exact training decision accounting; exploratory fixed-generator pilot only.
- [Execution addendum: M0a/M0b tests and detailed M0c handoff](agi-execution-addendum-2026-11-12.md): status, critical adversarial findings, next implementation sequence and independent benchmark skepticism.
- [Brain World sweeps as brain-result/1](brain-world-sweeps-results-2026-11-30.md): sleep, k-WTA, timeout, orient and SI re-run on current code, seeds 1–10, two identical CI runs (#131).
- [WP3 sealed confirmation results](m0c-sealed-confirmation-results-2026-11-30.md): second generator (rooms, maze), 20 seeds; Brain candidate 0, tabular control 3%/0% after 81% on training layouts; **HOLD**, M0 open.
- [WP2 goal-coding results](m0c-goal-coding-results-2026-11-30.md): Brain delivers 0 on the #216 families at every η and goal coding; best control q-relative 13%/8% heldout vs 0.5 ceiling; no learner transfers.
- [WP1 step-normaliser results](m0c-step-norm-results-2026-11-30.md): opt-in `GAINS.stepNorm`; `fanin` chosen; native Brain has a 1-point usable step window (NEGATIVE), trace-one-step and no-hidden PASS; dev seeds only.
- [WP1 step-normaliser protocol](m0c-step-norm-protocol-2026-11-30.md), [WP2 goal-coding protocol](m0c-goal-coding-protocol-2026-11-30.md), [WP3 sealed-confirmation protocol](m0c-sealed-confirmation-protocol-2026-11-30.md): preregistrations for blueprint v1.2.
- [AGI research execution blueprint v1.3](agi-execution-blueprint-v1.3-2026-11-30.md): plan after v1.2 HOLD; reward-starvation diagnostic, equal-curriculum learnability gate before any sealed set, fresh sealed confirmation; executed: WP1 PASS, WP2 gate FAIL → D2 (Brain learner is the bottleneck), WP3 not run, sealed families closed.
- [WP1 reward-starvation protocol](m0c-reward-starvation-protocol-2026-11-30.md) / [results](m0c-reward-starvation-results-2026-11-30.md), [WP2 curriculum-gate protocol](m0c-curriculum-gate-protocol-2026-11-30.md) / [results](m0c-curriculum-gate-results-2026-11-30.md), [WP3 sealed-confirmation protocol](m0c-sealed-confirmation-v13-protocol-2026-11-30.md) (not run): blueprint v1.3.
- [AGI research execution blueprint v1.2](agi-execution-blueprint-v1.2-2026-11-30.md): M0 close-out plan after Rounds 24–30; width-independent step, relational goal coding vs fair controls on independent families, sealed confirmation; **proposed, not executed**.
- [AGI research execution blueprint v1.1](agi-execution-blueprint-v1.1-2026-11-12.md): revised canonical M0-to-M8 implementation protocol, explicit code-backed measurement blockers and ordered PR handoffs; **M0 is ready for coding, later stages conditional**.
- [Historical execution blueprint v1.0](agi-execution-blueprint-2026-11-12.md): preserved predecessor for the Git review record.
- [M0 code-audit knowledge note](agi-audit-knowledge-2026-11-12.md): precise source inspection, important negative limitations, primary external references, and open falsification questions; not an experiment.
- [Append-only adversarial review ledger](agi-review-ledger.md): chronological review rounds, rejected shortcuts, changed decisions, and a repeatable process to preserve subsequent review history in Git.
- [Existing adversarial implementation plan](adversarial-implementation-plan.md) and [sparse brain experiment plan](sparse-brain-next-implementation-plan.md) remain detailed source plans; issue #120 owns goals and #136 owns ordering.


- [Sparse structural-plasticity pilot](sparse-plasticity-pilot.md) — reward-modulated micro-synapse formation/pruning, explicit connection budgets and controls; [10-seed result](sparse-plasticity-results-2026-11-12.md) (toy task, non-anatomical).

| Path | What |
|---|---|
| [implementation-status.md](implementation-status.md) | Which open and closed issues are actually implemented, tested and recorded on `main`, with file links (#103). Lists closed issues whose code was never pushed (#128). |
| [papers.md](papers.md) | Every reference cited by the topic files: citation, which topics cite it, DOI/link, open-access status, PDF link. Generated, and refreshed weekly by the `Paper catalog` workflow, which opens a PR when it changes. |
| [fetch_papers.py](fetch_papers.py) | Builds `papers.md` offline from the topics and `papers.json` (the cache of OpenAlex lookups); `--check` fails when it is out of date (CI runs it); `--enrich` looks new references up online; `--pdf` downloads open-access PDFs. Stdlib only. |
| [learning-algorithm-hypotheses.md](learning-algorithm-hypotheses.md) | Research thread: 170 ranked, testable hypotheses on the brain's unknown learning algorithm (abstraction, language, reasoning), with Next up and a results log. Start here to resume. |
| [hypotheses-explained/](hypotheses-explained/README.md) | Every one of the 170 hypotheses in simple language, with a step-by-step brain workflow (if true) and a test workflow. One file per section A-K. |
| [learning-algorithm-sources.md](learning-algorithm-sources.md) | The 185 papers cited by the hypotheses: verdict, official link, open-access PDF. Generated by `verify_sources.py` from `learning-algorithm-sources.tsv`. |
| [learning-algorithm-notes/](learning-algorithm-notes/README.md) | Per-paper notes for those sources: question, method, experiments, key results, caveats, and whether each paper supports its hypothesis row. |
| [verify_sources.py](verify_sources.py) | Checks each source in the TSV (Crossref, then Semantic Scholar), downloads open-access PDFs to `pdfs/learning-algorithm/` and links the citations in the hypotheses file. Stdlib only. |
| [agent-learning-user-guide.md](agent-learning-user-guide.md) | Step-by-step quick start and working examples for Claude Code, ChatGPT/Codex, GitHub Copilot, Cursor, Gemini CLI and OpenCode, plus evaluation, security and troubleshooting. |
| [agent-learning-architecture.md](agent-learning-architecture.md) | Evidence-based architecture for agent learning using approved skills, RAG, research/critic subagents, a knowledge base, and plugin tools, plus matched-budget evaluation plan. |
| [agent_learning.py](agent_learning.py) | Offline provider-neutral integration: scoped skill selection and proposed revisions, source-versioned lexical RAG, reviewed KB promotion, plugin permission gates, subagent hooks and verified-feedback retry. Test: `python research/test_agent_learning.py`. |
| [llm-mistake-learning.md](llm-mistake-learning.md) | Verified-feedback memory for LLM mistakes: runnable provider-neutral prototype, external verifier contract, held-out evaluation, privacy safeguards, and plans for SFT/DPO weight updates. |
| [continual-guard.md](continual-guard.md) | Archive integrity gate for held-out transfer, reversal, the replay-sampler comparison (#152) and the shared-network RL runs (#153), with pinned failed runs and synthetic regression tests (partial #154). |
| [llm_mistake_learning.py](llm_mistake_learning.py) | Memory, retrieval, retry after verified correction, atomic persistence, and frozen holdout helper. Test: `python research/test_llm_mistake_learning.py`; demo: `python research/llm_mistake_learning.py`. |
| [replay_selection.py](replay_selection.py) | Experiment for #84: which replay selection rule (random, recent, high error, least replayed) protects old tasks best per replayed sample, with and without SHY-style downscaling. numpy, about a minute. Result in `function/sleep-and-memory-consolidation.md`. |
| [credit_assignment.py](credit_assignment.py) | Experiment for #92 (H001-H003): do predictive coding updates match backprop's gradients, and do feedback alignment and direct feedback alignment train hidden layers? numpy plus sklearn's bundled digits (`pip install ".[research]"`), about 10 seconds. Result in `learning/brain-inspired-learning-algorithms.md`. |
| [dendritic_neurons.py](dendritic_neurons.py) | Experiment for #85: point neurons (one or two dense hidden layers) vs two-layer dendritic neurons at equal parameters and multiply-adds, on parity, a feature-conjunction task and 8x8 digits, trained by backprop and by feedback alignment. numpy plus sklearn's digits, a few minutes (learning-rate tuning included). Result in `anatomy/dendritic-computation.md`. |
| [brainscore_saturation.py](brainscore_saturation.py) | Analysis for #88: has the ImageNet-accuracy to Brain-Score link saturated? Line vs hinge fits per score (average, neural, behaviour, V1-IT), rank tests above 70% top-1, and an exploratory pretraining-data control. numpy, a few seconds. `--fetch` saves a new dated leaderboard snapshot to `data/`. Result in `function/sensory-systems-and-vision.md`. |
| [wm_capacity_models.py](wm_capacity_models.py) | Analysis for #90: slots, slots + averaging, variable precision and TCC fitted per subject to three open colour-wheel sets, scored by 5-fold cross-validated log-likelihood; `--synthetic` checks model recovery. scipy, about an hour. Downloads the data once (`pip install rdata`); writes `data/wm_capacity_cvll.csv`. Result in `function/attention-and-working-memory.md`. |
| [spike_timing_areas.py](spike_timing_areas.py) | Analysis for #86: decode stimulus identity from spike counts, 10 and 5 ms bins and first-spike latency, 20 units per area, in the 32 Allen Visual Coding Neuropixels sessions; `--synthetic` checks the pipeline. numpy; `--fetch` (pandas, h5py, remfile) extracts trial-aligned spikes from S3 once (about 15 min with 8 parallel sessions), decoding about 20 min on 4 cores. Writes `data/allen_vcn_timing_<date>.csv`. Result in `function/neural-coding-and-computation.md`. |
| [cotuned_inputs.py](cotuned_inputs.py) | Analysis for #87: do inputs from similarly tuned neurons land within 10 µm of each other on the dendrite? Ding et al.'s 148 proofread, tuned presynaptic neurons, their synapses on v661 skeletons, a within-neuron label shuffle (1,000); `--synthetic` checks the pipeline and the null's false-positive rate. numpy and scipy. `--fetch` (pandas, h5py) downloads about 1 GB of tables and 1,845 skeletons from BossDB (about 25 min) and saves `data/microns_cotuned_inputs_v661.npz` (git-ignored); later runs analyse it in seconds. Result in `anatomy/dendritic-computation.md`. |
| [llm_brain_match.py](llm_brain_match.py) | Analysis for #89: does GPT-2 predict story-listening fMRI (LeBel et al. 2023, 5 subjects, 25 stories, 2,000 repeat-reliable voxels each) beyond word rate and unigram/trigram surprisal? Leave-one-story-out ridge, variance partitioning, controls with static embeddings, GPT-2 surprisal, an untrained GPT-2 and a time-shifted GPT-2; GPT-2 runs in numpy from the original checkpoint. `--synthetic` checks the pipeline. `--fetch` (h5py, regex) streams about 45 GB from OpenNeuro, keeps about 1 GB in `~/.cache/brain-kb`, about an hour on 4 cores; writes `data/llm_brain_match_lebel2023.csv`, which later runs read in seconds. Result in `function/language-and-llms.md`. |
| [h101_transfer.mjs](h101_transfer.mjs) | Experiment for H101: in Brain World's listen task, train with red, green and blue objects, then time how fast each arm passes with yellow, cyan and magenta. Arms: the local rule, the local rule plus sleep replay, and backprop into the same network; for H103 also each of the first and third with a colour-blind where-pathway prior. Node, about 40 minutes for 5 seeds. Result in `learning/brain-inspired-learning-algorithms.md`. |
| [result_schema.py](result_schema.py) | The shared result file for learning experiments (#104), `brain-result/1`: commit, command, environment, full config, budgets, metric directions, and one row per arm x seed with status (`ok`, `failed`, `timeout`, `error`), reason, seconds and scores. Failed and crashed runs stay in the denominators. Validates a file and prints per-arm means with bootstrap 95% intervals and paired sign-flip p values against the baseline arm. Runs that carry a `split` (a task) are summarised per split, never pooled. `make_result()` builds one from Python; `game/world/result.mjs` from Node. Written with `--out` by `replay_selection.py`, `credit_assignment.py` (H002/H003), `dendritic_neurons.py`, `h101_transfer.mjs` and `game/world/` `sweep.mjs`, `reversal.mjs`, `transfer.mjs`, `baselines.mjs`, `rl.mjs`, `heldout.mjs`; not by `brainscore_saturation.py`, a regression on one leaderboard snapshot with no arms or seeds. Stdlib only; `test_result_schema.py` checks it against `results/fixtures/sweep.log`. |
| [dashboard.py](dashboard.py) | Experiment comparison dashboard (#107): one static HTML page from `brain-result/1` files (default `results/*.json`), never from prose. Per file: commit, command, environment, budgets and full config; per arm (and split) runs started and ok, each metric's mean with a bootstrap 95% interval and the paired difference to the baseline with its sign-flip p; a per-seed dot plot; every run with its status and reason. Missing, unreadable and invalid files are listed, and files of one experiment whose budgets, world version or config (seeds aside) differ are flagged as not comparable. `--csv` exports one row per run and metric, `--json` the records as read with their summaries and flags. Stdlib only; `test_dashboard.py` runs in CI. |
| [claims.tsv](claims.tsv), [check_claims.py](check_claims.py) | Claim-to-evidence register (#117): each major claim with its status (`established`, `measured`, `hypothesis`, `unsupported`), kind (`biology`, `behaviour`, `analogy`, `aspiration`), the file and a quote that states it, its source or result file, the commit and the review date. The checker fails when an established claim has no source, a measured one has no valid `brain-result/1` file or another commit, its `check` (an arm's mean) does not recompute from that file, an analogy or aspiration is marked established or measured, or the quote is gone from its file; it warns on reviews over 183 days old and lists unsupported claims. A cited source counts as "cited", never as "reproduced". Stdlib only; `test_check_claims.py` runs in CI. |
| `data/` | Small dated snapshots of public data the analyses read (Brain-Score vision leaderboard: model, ImageNet top-1, average, neural, behaviour and per-region scores). |
| `pdfs/` | Downloaded open-access PDFs. Git-ignored (publisher copyright); run the script to fetch them. |

```
python research/fetch_papers.py            # rebuild papers.md offline (after editing references)
python research/fetch_papers.py --check    # is papers.md current? (offline, CI)
python research/fetch_papers.py --enrich   # online: look up references new since the last run
python research/fetch_papers.py --enrich --pdf   # ...and download open-access PDFs
python research/verify_sources.py          # re-check the hypotheses' sources + fetch PDFs
python research/replay_selection.py        # replay rule experiment (#84); --quick for a smoke run
python research/credit_assignment.py       # PC vs backprop, FA, DFA (#92); --quick for a smoke run
python research/dendritic_neurons.py       # point vs dendritic neurons (#85); --quick for a smoke run
python research/brainscore_saturation.py   # Brain-Score saturation re-check (#88); --fetch for a new snapshot
python research/wm_capacity_models.py      # WM capacity: slots vs resource (#90); --synthetic for model recovery
python research/spike_timing_areas.py --fetch   # spike timing vs count per visual area (#86); --synthetic for a pipeline check
python research/cotuned_inputs.py --fetch  # co-tuned inputs on the same branch, MICrONS (#87); --synthetic for a pipeline check
python research/llm_brain_match.py        # GPT-2 vs word statistics on story fMRI (#89); --fetch to rebuild, --synthetic for a pipeline check
python research/result_schema.py run.json  # validate a result file and summarise it per arm (#104)
python research/check_claims.py            # do the claims in claims.tsv still match their evidence? (#117)
python research/dashboard.py --html results.html --csv results.csv   # compare every result file (#107)
node research/h101_transfer.mjs            # local rule (+ replay) vs backprop transfer (H101), and prior arms (H103); --quick for a smoke run
```

Re-run after adding references to a topic. It resolves each reference through
OpenAlex (DOI, arXiv id, or exact title) and tries the open-access PDF URLs
OpenAlex and Semantic Scholar report. Publishers that answer scripts with a bot
check (eLife, bioRxiv, PMC, J Neurosci) stay as `oa` links: open them in a
browser. Closed-access papers are listed with their DOI only.

The per-paper findings, grouped by theme, are in
[guides/key-papers.md](../guides/key-papers.md).

## Audit (2026-10-11) in brief
An external audit of the repo recommended, before adding more topics: CI, a
license, `pyproject.toml`, community files, headless level-winnability tests,
read-only CI permissions, unique topic names in `build_index.py`, atomic save
files, independent review of the `draft` topics, and a per-model scorecard
against published data. All of these have landed except the topic review
(issue #21, now #132). The level split is `game/level_engine.py` (rules, no Tk)
under `game/levels.py` (Tk view), #133. Its evaluation advice now lives in
[simulation/evaluating-brain-models.md](../simulation/evaluating-brain-models.md).
The full report is in git history (`git show 033e79a:research/deep-research-report.md`).

- [R0 evidence reproducibility audit (2026-12-16)](r0-rerun-audit-2026-12-16.md): two existing CI reruns match 675 archived rows; partial integration gate, no promotion.
