# Brain World: a creature that learns on its own

A 3D browser simulation. A creature with a colour retina, a fovea, a cochlea, two legs, an arm and a
pen trains on five engineered curriculum skills: **walk, grasp, listen, read, write**.
The scenes, rewards, sensory mappings, legal actions and the later-stage automatic gait scaffold
are programmed; the actor/critic weights are updated from experienced rewards rather than scripted
solutions. This is within-environment local learning, not demonstrated general intelligence.
A reward-prediction error (called dopamine in the model) modulates synaptic eligibility traces.
Brain Lab (`game/play.py`) has you operate one mechanism at a time.
Here you watch the mechanisms work together in one learner.

A user guide with a screenshot of every feature is in [docs/app-guide.md](../../docs/app-guide.md).

## Run

```
python -m http.server 8000        # from the repo root
# open http://localhost:8000/game/world/
# open http://localhost:8000/game/world/?retina=grid   # a 15 x 5 ray grid retina (see "Grid retina")
node game/world/test_brain.mjs    # headless check, seed 1, about 90 s
node game/world/test_brain.mjs 1 2 3   # several seeds, as CI runs it
node game/world/perform.mjs brain.json # score a saved brain per skill, learning off
node game/world/baselines.mjs --creature  # random and heuristic baselines vs the creature (see "Baselines")
node game/world/rl.mjs                    # actor-critic (backprop) baseline per skill, about 4 min (see "Baselines")
node game/world/reversal.mjs --arms off,surprise   # hidden rule changes (see "Reversal")
node game/world/sweep.mjs --arms rehearse30,rehearse10+sleep,rehearse0+sleep,rehearse10+sleepActor,rehearse0+sleepActor --jobs 2   # rehearsal vs sleep replay, seeds 1-10 (see "Sleep")
node game/world/sweep.mjs --arms rehearse30,kwta20,kwta35,kwta50 --jobs 2   # k-WTA sparsity (see "Sparsity")
node game/world/sweep.mjs --arms rehearse30,timeoutSense,timeoutBootstrap --jobs 2   # time-limit bootstrapping (see "Timeouts")
node game/world/sweep.mjs --arms copy,copy+si,copy15,copy15+si --jobs 2   # synaptic intelligence and a sixth skill (see "Synaptic intelligence")
node game/world/sweep.mjs 1 2 3 4 5 --arms rehearse30,joints,cpg --jobs 4   # torque and pattern-generator legs (see "Jointed legs")
node game/world/sweep.mjs --arms rehearse30,grid --jobs 3   # the grid retina (see "Grid retina")
node game/world/sweep.mjs --arms hebb,hebbAll,hebbOnline,grid+hebb --jobs 3   # learned features (see "Learned features")
node game/world/transfer.mjs              # new letters from known strokes, seeds 1-10, about 1 min (see "New letters")
node game/world/heldout.mjs               # held-out rooms, tone mapping and letters, seeds 1-10 (see "Held-out")
node game/test_browser.mjs                # both demos in headless Chromium: save/load, teach, mobile (#109)
```

`game/test_browser.mjs` needs playwright and chromium (`npm i -g playwright three@0.160.0`,
`npx playwright install chromium`). It serves the repo itself and three.js from the local copy, so
it runs offline, and fails on any console error. CI runs it; `--extended` also loads Brain Lab,
which downloads Pyodide from its CDN.

Three.js loads from the jsDelivr CDN. Everything else is in `brain.js` (simulation, no DOM) and
`index.html` (3D view, panels, sound). Press **Fast forward** to reach graduation in about two minutes.
Then **Watch** shows it practising each skill, with the tones played aloud. **Save brain**
downloads its weights and progress as JSON, and **Load brain** picks up from such a file, so a
graduated creature does not need training again. A loaded brain restarts the episode it was saved in.
Each save carries a `meta` model card (#55): seed, creation time and `GAINS` from birth, plus one
row per save with the perform-mode score of every learned skill. It also records the episode at
which each skill passed (`passedAt`, #98), so "What it is learning" can say how many episodes each
took even for a save made without the page; an older save shows "Learned" alone. When a skill passes, the
**Checkpoints** list next to Save offers that moment's brain for download.

A first visit opens a three-line intro (reopen it with **What is this?**). A caption under the room
says in plain words what the creature is doing and why dopamine rose or dipped, and every panel label
has a hover explanation. When a skill passes, a toast over the room names it and says what the
creature can now do (#34).

**Teach** in the skill picker makes you the teacher (see "Teach mode" below). Drop cubes and balls
by clicking the floor, play a tone, and watch it fetch. **Give reward** (key R) works in every mode.

## The curriculum

| # | Stage | What it must discover | Pass |
|---|---|---|---|
| 1 | Learn to walk | Push a forward leg, lift it again, alternate. Reward: distance covered. | 80% of 50 episodes |
| 2 | Find food and grasp it | Walk to the one object and grasp it within reach | 75% |
| 3 | Listen | Three coloured objects. A tone (262, 392 or 587 Hz) names the colour that is food | 70% |
| 4 | Read | Three white cubes with the letters T, L, X. The tone names the letter, so it must read it with the fovea | 60% |
| 5 | Write | At a board, the tone names a letter. Draw it with two of six pen strokes | 80% |
| (6) | Copy (optional, #56) | At the board, no tone: draw the letter shown on the fovea (T, L or X) | 80% |
| (7) | Copy new letters (optional, #37) | The same, with three new letters made of known strokes: Γ, ⊥, 7 | 80% |

The letters it reads and the letters it writes are the same 5×5 stroke shapes. The two optional
stages are not in the page's curriculum; `sweep.mjs` (copy) and `transfer.mjs` (new letters) add them.

## The brain

- **Senses:** a 15-ray retina (RGB times nearness; `GAINS.retina = "grid"`, page `?retina=grid`, makes it
  5 rows of 15, see "Grid retina"), a 5×5 fovea that resolves the letter on the
  object in a ±0.2 rad central cone, three cochlea bands, leg position and the pen pad. On the page,
  that cone turns dark violet while a letter is in it.
- **Fovea memory:** a decaying trace of the fovea (×0.9 per step), so the last letter seen stays
  in its senses for a few steps after the gaze moves on. Each leg push turns 0.3 rad, wider than
  the fovea, so a letter is in view for only a step or two. This is a crude stand-in for working
  memory (persistent activity in prefrontal cortex). It is a model choice, not a claim about how
  reading works.
- **Expansion:** 1,000 fixed random units, as in cerebellar granule cells or the mushroom body. Each
  one is driven by one local patch of a sense, and sound scales that drive by a random gain (gain
  modulation). An additive mix learned the tone tasks far too slowly.
- **Context gating, with the context inferred:** each of 8 context slots switches off a fixed random
  half of the expansion units, so each skill mostly trains its own units while the raw senses stay
  shared (context-dependent gating, Masse, Grant and Freedman 2018). The creature is never told the
  task. It pools what it has sensed this episode into 5 bits (something white, something coloured,
  a tone, a letter on the fovea, the board) and picks the slot whose prototype matches; at the end
  of an episode that summary joins its slot or founds a new one (adaptive resonance, Carpenter and
  Grossberg 1987). See "Inferred context" below. That prefrontal cortex gates hidden units this way
  is a hypothesis, not established; that it picks the context by clustering scene summaries is
  also a hypothesis.
- **Actor-critic with traces:** dopamine is `δ = r + γV(s') − V(s)`. Weight change = trace × δ. There
  is no backprop.
- **Habit:** after stage 1 the gait is automatic, so a pushed leg swings forward by reflex. Later
  stages choose which leg to push, or grasp.
- **Replay:** 30% of later episodes rehearse an earlier skill. Without replay, grasp, listen and read
  fell to chance once it learned to write (catastrophic forgetting). Walking is not replayed, because
  its distance reward fought against stopping to grasp. After graduation it cycles grasp, listen,
  read and write.
- **Episodic store and sleep (off by default):** a hippocampus-like ring buffer keeps the last 2,048
  training steps, each written once as it happens. Every `GAINS.sleepEvery` episodes, a sleep phase
  replays 200 of them offline to the critic, with TD(0) and the live traces untouched. It replays a
  step only if the step ended its episode or its true next step is still stored, and it never
  replays a time-limit cut. `GAINS.sleepActor` replays the actor too, with a truncated importance
  weight. The store is saved with the brain. See "Sleep" below.

## What the test shows, and its limits

`test_brain.mjs` asserts every stage is learned within 20,000 episodes. It then asserts that after
graduation each skill stays well above chance: grasp ≥ 0.7, listen ≥ 0.5, read ≥ 0.4, write ≥ 0.5.
Chance is about 0.33 for listen and read, and 1/18 for write. Seed 1 (the page's first brain) passes:
grasp 0.80, listen 0.67, read 0.85, write 0.69. CI runs seeds 1–3.

Across seeds 1–10, 9 pass everything. The tenth (seed 5) keeps read at 0.37, just under the mark.
The fovea memory mainly speeds up reading. On seed 1, read passes in 2,951 episodes instead of
5,699, and it keeps 0.85 instead of 0.52. Over seeds 1–10, read takes 5,400 episodes on average
instead of 6,300, and keeps 0.55 instead of 0.51 (seed 9's 0.38 becomes 0.51, seed 5's 0.53
drops to 0.37). The effect varies a lot between seeds, so the read mark stays at 0.4. A "look"
saccade action that turned the gaze to the next object was tried with it. It sped reading up on
some seeds, but one or two of ten never learned to read, so it was dropped.

With the earlier 600 units and no gating, only 5 of 10 passed: the rest stalled on listen or read,
or kept them too weakly. Most of the gain came from the larger layer: 1,000 units without gating pass
8 of 10. Gating adds a little on top, mostly to listening (mean kept listen 0.70 against 0.62 without
it). Interleaving one network across four tasks still keeps some interference, and reading is
still the weakest skill.

Gating did not let replay drop. With replay at 0.15 instead of 0.3, over seeds 1–10, 9 still pass,
and the write stage passes sooner (7,200 episodes on average instead of 8,800). Mean kept scores
barely move: grasp 0.78 (was 0.82), listen 0.66 (0.69), read 0.55 (0.55), write 0.69 (0.66). But
seed 8 never learns to read within 20,000 episodes, and seed 1 keeps read at 0.52 instead of 0.85.
So replay stays at 0.3.

Last, it saves and reloads the brain and checks that the copy takes the same 2,000 actions as the
original. A second part tests the episodic store with sleep on. A spy records which episode and
step wrote each slot. Then 10,000 replay draws must each have their true next step after:
- the buffer wraps;
- perform mode is switched on and off mid-episode;
- the stage changes mid-episode;
- a save is loaded 40 steps into an episode, which must also store no step twice.

## Sleep: can offline replay replace live rehearsal? (#64)

> **Current-code re-run (2026-11-30):** the sleep sweep was re-run on seeds 1–10 as brain-result/1; see [the archived results](../../research/brain-world-sweeps-results-2026-11-30.md). The numbers below were measured on older code and are kept unchanged.

`node game/world/sweep.mjs [seeds] [--arms ...] [--jobs N]` trains every arm × seed in its own
process and scores the kept skills over 4,000 graduated episodes. Each job needs about 100 MB, so
pass `--jobs 2` on a busy machine. Seeds 1-10, 2026-10-12. The decision rule, fixed in the issue
before the run, was: sleep may take over only if 10% rehearsal plus sleep learns every stage on
at least as many seeds as 30% rehearsal.

| Arm | All stages learned | Kept every skill above the test's bars | Episodes to graduate (mean) | Write stage | Kept grasp / listen / read / write |
|---|---|---|---|---|---|
| 30% rehearsal, no sleep (default) | 10/10 | 9/10 | 18,202 | 8,773 | 0.82 / 0.69 / 0.55 / 0.66 |
| 10% rehearsal + sleep (critic) | 10/10 | 10/10 | 15,058 | 8,665 | 0.76 / 0.66 / 0.54 / 0.67 |
| 0% rehearsal + sleep (critic) | 9/10 | 5/10 | 11,224 | 6,281 | 0.71 / 0.61 / 0.48 / 0.66 |
| 10% rehearsal + sleep (actor too) | 10/10 | 6/10 | 12,347 | 4,639 | 0.72 / 0.62 / 0.47 / 0.67 |
| 0% rehearsal + sleep (actor too) | 9/10 | 6/10 | 8,992 | 2,557 | 0.73 / 0.63 / 0.47 / 0.73 |

Episode means cover the seeds that passed. The comparisons with 30% rehearsal use an exact paired
sign-flip test on per-seed differences, over the seeds that passed in both arms. `sweep.mjs`
prints this table and the p values, and `--from <log>` reprints them from a saved run.
`--out run.json` (with or without `--from`) also writes the shared result file (#104), every run
included with its status; `python research/result_schema.py run.json` validates and summarises it.
- **10% + critic sleep** passes the decision rule. It saves 3,144 episodes, which is not
  significant (p = 0.21).
- **Replaying the actor** saves 5,854 episodes (p = 0.029) and 4,134 on write (p = 0.002), but
  forgets more.
- **With no rehearsal**, the store holds only recent steps, so old skills fade. Seed 8 (critic
  only) and seed 7 (actor) never learned to read.

Sleep is still off by default, for one reason the rule did not measure. With 10% rehearsal plus
critic sleep, greedy write in perform mode scores 0.67, 0.63 and 0.66 on seeds 1-3 (900 episodes
each), where it was 1.00. Sampling is unchanged at 0.61, 0.58 and 0.62. About 2/3 suggests one of
the three letters now has the wrong most-likely stroke pair; why is not yet known. To try sleep,
set `GAINS.replay = 0.1` and `GAINS.sleepEvery = 20`.

That a brain replays during sleep is established (Wilson and McNaughton 1994). That this ring
buffer works the way the hippocampus selects what to replay is not claimed. Which steps to replay
is open, issue #84.

### Prioritized, failure-aware offline replay (experimental #152)

**Prior work:** Schaul, Quan, Antonoglou and Silver (2016),
[Prioritized Experience Replay](https://arxiv.org/abs/1511.05952),
tested TD-error-based prioritization and importance correction in deep Q-learning.
This implementation adapts the *sampling idea* to Brain World's local,
backprop-free critic/actor updates; results in DQN do **not** establish
benefits here or validate a biological replay mechanism.

`GAINS.sleepSampler` defaults to `"uniform"`; this preserves the old rejection
sampler and its RNG sequence. Opt-in `"td"` samples by observed absolute TD
error to power `sleepPriorityAlpha` (0.6). `"td-mix"` reserves
`sleepUniformMix` (0.2) probability for uniform coverage, which helps prevent
over-replaying stale high-error memories. `"td-shuffle"` keeps the same TD
error distribution but assigns priorities to other transitions via a fixed
permutation, as a negative control for chance correlations. `"failure"` allocates half the
sampling probability to observed terminal failures and half to other valid
transitions when both groups exist; it does **not** infer hidden causes.
Only terminal outcomes actually observed by the environment populate this flag.

Samples are drawn *only* when a true successor exists or when terminal, never
from a timeout cut. The sampled TD error refreshes the stored priority.
`sleepImportanceBeta` (1) applies normalized inverse sampling-probability
weights to both critic and opt-in actor updates. This corrects the sampling
distribution in expectation up to a common learning-rate factor; actor
off-policy clipping is still separate. Stored priorities/failures survive
save/load; historical checkpoints without these fields initialize unknown
priorities to 1 and known failures to 0, without inventing outcomes.

Run the paired-seed initial curriculum/retention experiment (same environment
budget, sleep count, capacity and memory, all timeouts retained in the result):

```bash
node game/world/test_prioritized_replay.mjs
node game/world/sweep.mjs 1 2 3 4 5 6 7 8 9 10 --jobs 2 --arms sleep-no-replay,sleep-uniform,sleep-td,sleep-td-shuffle,sleep-td-mix,sleep-failure --out research/results/replay-local.json
python research/result_schema.py --check research/results/replay-local.json
python research/analyze_replay.py research/results/replay-local.json
```

**Preregistered comparison (before the first multi-seed result, 2026-11-06):**
use seeds 1-10, 20,000 episodes per curriculum stage, 4,000 graduated
scoring episodes, `memCap=2048`, 10% live rehearsal, 200 critic-only
sleep updates every 20 episodes, and a fixed 0.6 priority exponent with
0.2 uniform mixture. Include *every* attempted arm and seed, even if a stage
times out; report graduation fraction as well as conditional retention scores.
Primary hypothesis (the **only** confirmatory contrast): `sleep-td-mix`
improves the paired mean of grasp/listen/read/write retention over
`sleep-uniform`. Other sampler arms are exploratory controls and do not
qualify as independent positive discoveries. Evidence strong enough to
consider enabling the mixture requires at least 8 paired graduating seeds,
a mean gain of at least 0.03,
a paired 95% bootstrap interval with lower bound above zero, **no fewer**
completed curricula, no old-skill mean decrease greater than 0.03,
and replay-training runtime below 1.25 times uniform. Report the result
even if these conditions fail. Seed-level scores, per-stage episodes, timeout
rows, wall-clock seconds, memory capacity and replay settings remain visible
in the result. If nonuniform selection produces worse old-skill retention or
more failed graduations, leave uniform as the default. These thresholds do
not license tuning on held-out layouts or reverse rules.

**Result (seeds 1-10, 2026-11-11, commit 4eba435): the preregistered rule fails, so uniform stays the default.**
[research/results/replay-2026-11-11.json](../../research/results/replay-2026-11-11.json),
analysed with `python research/analyze_replay.py`. Retention is the frozen
score on each old skill after graduation; gains are paired against
`sleep-uniform` on seeds that graduated in both arms.

| arm | graduated | grasp | listen | read | write | paired gain [95% CI] | p | wall time vs uniform |
|---|---|---|---|---|---|---|---|---|
| `sleep-uniform` | 10/10 | 0.78 | 0.62 | 0.48 | 0.64 | baseline | | 1.00 |
| `sleep-td-mix` (confirmatory) | 10/10 | 0.80 | 0.62 | 0.51 | 0.64 | +0.013 [-0.006, +0.032] | 0.27 | 1.70 |
| `sleep-td` | 9/10 | 0.79 | 0.62 | 0.51 | 0.64 | +0.012 [-0.017, +0.038] | 0.47 | 1.63 |
| `sleep-td-shuffle` | 10/10 | 0.80 | 0.61 | 0.48 | 0.66 | +0.008 [-0.004, +0.021] | 0.28 | 1.32 |
| `sleep-failure` | 9/10 | 0.80 | 0.59 | 0.49 | 0.65 | -0.002 [-0.034, +0.028] | 0.91 | 1.12 |
| `sleep-no-replay` | 9/10 | 0.78 | 0.60 | 0.51 | 0.67 | +0.008 [-0.021, +0.037] | 0.59 | 0.93 |

- **The TD-error mixture gains 0.013 in retention, under the 0.03 required**, its interval
  includes zero, and it takes 1.70 times the wall time (limit 1.25). It fails three of the
  six conditions.
- **No sampler differs measurably from uniform, and neither does no sleep replay at all**:
  every interval includes zero. Shuffled priorities do about as well as real ones, so the
  small differences are not evidence that TD error picks useful memories here.
- Timeouts (kept in the file): `sleep-no-replay` seed 9, `sleep-td` seed 8, `sleep-failure` seed 5.

Still not measured for #152: reversal and unseen-letter tests under each sampler, and a
condition where surprise is misleading.

## Sparsity: k-winners-take-all (#82)

> **Current-code re-run (2026-11-30):** the k-WTA sweep was re-run on seeds 1–10 as brain-result/1; see [the archived results](../../research/brain-world-sweeps-results-2026-11-30.md). The numbers below were measured on older code and are kept unchanged.

`GAINS.kwta = k` keeps only the k strongest hidden units each step (0, the default, keeps
all). Seeds 1-10, 2026-10-12, 30% rehearsal, no sleep:

| Arm | All stages learned | Kept every skill above the test's bars | Hidden units on per step | Episodes to graduate (mean) | vs default (paired) |
|---|---|---|---|---|---|
| Default (no k-WTA) | 10/10 | 9/10 | 79 | 18,202 | - |
| k = 20 | 10/10 | 10/10 | 20 | 13,642 | -4,560 (p = 0.066) |
| k = 35 | 10/10 | 9/10 | 35 | 16,809 | -1,392 (p = 0.57) |
| k = 50 | 10/10 | 9/10 | 49 | 17,189 | -1,013 (p = 0.64) |

None of the k values slowed learning. k = 20 was faster on 7 of 10 seeds, but not
significantly. The code still updates every trace and weight densely each step, so fewer
active units does not yet mean less work. That would need event-driven updates. The
working is in `learning/efficient-brain-like-learning.md`. k-WTA stays off.

## Timeouts: end the task or bootstrap? (#54)

> **Current-code re-run (2026-11-30):** the timeout sweep was re-run on seeds 1–10 as brain-result/1; see [the archived results](../../research/brain-world-sweeps-results-2026-11-30.md). The numbers below were measured on older code and are kept unchanged.

Grasp, listen and read stop after `GAINS.maxSteps` = 150 steps. The critic treats that cut-off
as the end of the task (`learn(r, null)`): nothing comes after. Pardo et al. (2018) show that
when the time limit is not part of the task, the agent should instead bootstrap from the value of
the state it was cut off in, which is why Gymnasium splits `terminated` from `truncated`. Walk's
60-step limit *is* part of its task (it is scored on distance over time), and write never times
out, so both keep the old rule.

`GAINS.timeoutBootstrap`: 0 (default) ends the task; 1 also senses the cut-off state and throws
it away, which shifts the random stream exactly as bootstrapping does (the control); 2 bootstraps
from it and then clears the traces. Seeds 1-10, 2026-10-12, 30% rehearsal, no sleep:

| Arm | All stages learned | Kept every skill above the test's bars | Episodes to graduate (mean) | Kept grasp / listen / read / write (mean) |
|---|---|---|---|---|
| Default (end the task) | 10/10 | 9/10 | 18,202 | 0.82 / 0.69 / 0.55 / 0.66 |
| RNG control (sense, discard) | 9/10 | 9/10 | 17,802 | 0.82 / 0.68 / 0.61 / 0.66 |
| Bootstrap | 10/10 | 9/10 | 17,130 | 0.81 / 0.70 / 0.52 / 0.66 |

Bootstrap against the control, paired over the 9 seeds both passed: 517 fewer episodes
(p = 0.77), write 980 fewer (p = 0.56). The control's failure is seed 4, which never learned to
read in 20,000 episodes: the random stream alone moves a seed across the line, as it did in the
first, uncontrolled try (7 of 10 seeds, walk bootstrapped too). The rule set before the run was
to switch only if bootstrap passes at least as many seeds as the control **and** lowers no
skill's kept score. It passes more seeds but keeps read lower (0.52 vs 0.61) and grasp slightly
lower, so the default stays 0. With ten seeds, no difference here is distinguishable from seed
noise; the theory says bootstrapping is right, and this agent is too noisy to show it.

## Innate prior: an orienting reflex (#83)

> **Current-code re-run (2026-11-30):** the orienting sweep was re-run on seeds 1–10 as brain-result/1; see [the archived results](../../research/brain-world-sweeps-results-2026-11-30.md). The numbers below were measured on older code and are kept unchanged.

`GAINS.orient = g` adds a fixed bias that is never learned to the two leg-push logits:
`g × (left − right object salience)`, where salience per ray is `max(r, g, b) − 0.2`,
clipped at 0, so walls do not count. It turns the agent toward the brighter side. 0 (the
default) is off. Issue #83 crossed it (gain 1, untuned) with a better learning rule, actor
sleep replay, at 30% rehearsal. Seeds 1-10, 2026-10-12, passed / mean episodes:

| Arm | Grasp | Listen | All five |
|---|---|---|---|
| Default | 10/10, 840 | 10/10, 3,042 | 10/10, 18,202 |
| Reflex | 10/10, 53 | 3/10, 13,492 | 3/10, 34,047 |
| Actor sleep | 10/10, 808 | 10/10, 2,369 | 9/10, 16,322 |
| Reflex + actor sleep | 10/10, 77 | 6/10, 13,806 | 3/10, 29,160 |

The reflex makes grasp almost free (759 episodes saved, p = 0.002), then blocks listen: the
right object is the one that matches the tone, and the weights have to outweigh a bias that
always points at the brightest one. It stays off. The full table and the per-stage effects are
in `learning/efficient-brain-like-learning.md`. Running 16 jobs at once crashed one child out
of memory; it was re-run alone with `--jobs 1`.

## Synaptic intelligence and a sixth skill (#56)

> **Current-code re-run (2026-11-30):** the synaptic intelligence sweep was re-run on seeds 1–10 as brain-result/1; see [the archived results](../../research/brain-world-sweeps-results-2026-11-30.md). The numbers below were measured on older code and are kept unchanged.

Rehearsal protects the five skills only because they keep being practised. Issue #56 asked
whether a loaded brain forgets them when it learns a sixth, and whether synaptic intelligence
(SI; Zenke, Poole and Ganguli 2017) would let rehearsal drop from 0.3 to 0.15. SI is on top of the
gating, the pairing used by Masse, Grant and Freedman (2018).

**How SI works here.** Each actor and critic synapse keeps three numbers:
- `omega`, this stage's path integral of its learning (`dw² / lr`);
- `Omega`, its importance, summed over the passed stages;
- `anchor`, its value at the last stage pass.

Every update adds a pull back to the anchor of `min(1, si · lr · Omega)` of the way. At each
stage pass, `Omega += omega / ((w − anchor)² + 1e-3)`, the anchor moves to the current weights and
`omega` resets. `GAINS.si = 0` (the default) tracks nothing and only re-anchors at each pass, so
the CI output did not change line for line. Saves are now version 5 and hold `syn`, all three
numbers per synapse; a version-4 save migrates with `Omega = 0`.

**The sixth skill is copy** (`COPY`, added to `STAGES` only by the sweep). The creature is at the
board, there is no tone, and the target letter is shown on the fovea, so it must draw what it
sees. Its scene code `[0,0,0,1,1]` is new, and nothing in `Brain` changed for it.

**The run.** Each seed trains the five stages and saves. The save is loaded into six-stage code
(`growStages` resumes it at copy), and the old skills are scored in perform mode (300 episodes
each). The brain then learns copy for up to 20,000 episodes, and the old skills are scored again.

**Choosing the SI strength.** A pilot on seeds 1-2 settled it. With `si` = 0.1, 1 or 10, neither
seed learned listen. With 1e-2, neither seed learned it. With 1e-3, one of the two did not. Only
1e-4 let both learn every stage. Reward-driven updates are mostly noise, so for most synapses
`omega ≈ Δ²/lr` and `lr · Omega ≈ 1`: `si` is close to the share of the way pulled back on every
step. So the run uses `si` = 1e-4.

Seeds 1-10, 2026-10-13, `--jobs 6`:

| Arm | Five stages learned | Kept every skill above the bars | Copy learned | Copy episodes (mean) | Own slot for copy | Old grasp / listen / read / write, before → after copy | Mean drop |
|---|---|---|---|---|---|---|---|
| Rehearsal 0.3 (default) | 9/10 | 9/10 | 7/9 | 7,845 | 9/9 | 0.88→0.89 / 0.73→0.73 / 0.61→0.64 / 0.86→0.85 | −0.009 |
| Rehearsal 0.3 + SI | 7/10 | 6/10 | 7/7 | 10,999 | 7/7 | 0.83→0.83 / 0.56→0.56 / 0.48→0.47 / 0.95→0.96 | −0.003 |
| Rehearsal 0.15 | 9/10 | 9/10 | 9/9 | 12,170 | 9/9 | 0.83→0.85 / 0.70→0.69 / 0.60→0.60 / 0.75→0.78 | −0.007 |
| Rehearsal 0.15 + SI | 6/10 | 5/10 | 5/6 | 9,278 | 6/6 | 0.80→0.78 / 0.58→0.57 / 0.52→0.52 / 0.92→0.89 | +0.014 |

The default arm reproduces the "Inferred context" row exactly (9/10, 16,515 episodes), so saving,
loading and the new code changed nothing.

**What it shows:**
- **Learning copy made the brain forget nothing**, in any arm. The mean drop over the four old
  skills is within ±0.015, inside perform-mode noise at 300 episodes. Copy founded its own
  context slot on every one of the 31 runs that reached it, with 100% of its episodes there. So it
  trains its own half of the hidden units, and rehearsal covers the ~25% the masks share.
- **SI only cost.** It lost 2-3 seeds in the first five stages (listen on seeds 3 and 6, read on
  seed 5) and lowered kept listen and read. Against rehearsal 0.3, SI with rehearsal 0.15 dropped
  0.018 more (p = 0.094, n = 6, paired sign-flip).
- **The hypothesis is not supported**, and its premise did not hold: there was no forgetting
  for SI to prevent. Rehearsal 0.15 without SI also forgot nothing. SI stays off.
- **Copy is the slow stage.** At rehearsal 0.3 it missed the 80% mark within 20,000 episodes on
  seeds 4 and 7; at 0.15, all 9 learned it. More episodes of the new skill helped more than
  protecting the old ones.

That synapses are tagged and later captured for long-term change is established (synaptic tagging
and capture, Frey and Morris 1997). That real synapses keep an SI-like importance is a hypothesis.

## New letters: does it learn to learn? (#37)

Γ (top bar + left bar), ⊥ (bottom bar + middle bar) and 7 (top bar + /) use only strokes that T,
L and X already use. If the brain had learned strokes as parts, a brain that can copy T, L and X
should copy the new letters sooner than a naive one. `node game/world/transfer.mjs` trains two
brains per seed, at the board only and with no rehearsal: one learns copy (T, L, X) and then copy
new letters; the naive one learns copy new letters from scratch. Seeds 1-10, first run 2026-10-15,
re-run 2026-11-10 with the same numbers
([research/results/transfer-2026-11-10.json](../../research/results/transfer-2026-11-10.json)),
episodes to 80% of 50:

| | Copy T, L, X (first letters) | New letters after them | New letters, naive | Success in the first 100 episodes, after / naive |
|---|---|---|---|---|
| Mean over the 9 seeds where both learned | 6,593 (10 seeds) | 7,183 | 5,872 | 0.08 / 0.07 |

The experienced brain was faster on 5 of 9 seeds, slower on average by 1,311 episodes (paired
sign-flip p = 0.36), and started no better: chance is 1/18. Seed 10's naive brain did not learn in
20,000 episodes; its experienced one took 16,515. So **no transfer was measured**. The likely
reason, a hypothesis: the actor maps whole letter patterns to strokes through random expansion
units, so nothing in it stands for a stroke, and the new letters share the copy context slot, where
the old letter-to-stroke habits compete (Γ shares a whole bar with T, whose middle bar is now wrong).
Stroke-level features (for example the learned Hebbian features of #65) are the next thing to try.
`test_brain.mjs` runs both brains on each seed it is given, asserts that copy and then new letters
are learned within 20,000 episodes, prints the counts, and checks that the new letters are on the
fovea and graded against the letter shown. Two-letter words and spoken (formant) words, the other
two ideas of #37, are not done.

## Perform mode: using a trained brain

`world.perform(key)` locks every episode to one skill and turns learning off: the brain acts and
still computes dopamine, but no weight, success window, log entry or stage changes. `perform(null)`
goes back to training. A save made while performing resumes training on its own stage.
`perform.mjs` scores a save this way (`--seed N` trains that seed to graduation in memory instead).
On the page, the skill picker next to Load does the same: pick a skill to watch the loaded brain use
it (the banner counts its successes and the learning curve stays still), or "Train" to resume.
With learning on, every action and random draw is the same as before, so training episode counts
did not change.

With learning off, exploring is no longer needed for learning, so a skill can take its most likely
action (greedy) instead of sampling. That only helps some skills. `node game/world/perform.mjs
--seed N --greedy ""` (all sampling) against `--greedy walk,grasp,listen,read,write` (all greedy),
500 episodes per skill on each seed's graduation brain:

| Skill | Sampling (seeds 1, 2, 3) | Greedy (seeds 1, 2, 3) |
|---|---|---|
| walk | 0.99, 0.99, 0.79 | 1.00, 1.00, 1.00 |
| grasp | 0.81, 0.75, 0.83 | 0.67, 0.58, 0.72 |
| listen | 0.66, 0.72, 0.59 | 0.29, 0.77, 0.40 |
| read | 0.85, 0.61, 0.50 | 0.62, 0.36, 0.14 |
| write | 0.67, 0.52, 0.64 | 1.00, 1.00, 1.00 |

So `GAINS.performGreedy` is walk and write, the default for `perform`. Grasp, listen and read are
searches: a fixed policy turns the same way from the same view forever, and in a partially
observed task the best memoryless policy can be stochastic (Singh, Jaakkola and Jordan 1994). A
temperature between 0 and 1 for the search skills is the next knob to try (untested).
`test_brain.mjs` performs each kept skill for 200 episodes on the trained brain, asserts it stays
at the kept bar, and asserts the weights, slot prototypes and stage are unchanged.

**Free play (#62).** `perform("any")` (page: "Use: any scene") draws a random scene each episode
and never says which. Since the brain infers its context slot (#60), it has to find the skill
itself; greedy follows the scene's entry in `performGreedy`. `perform.mjs --seed N any` prints the
success rate per scene and the share of steps on its most used slot. Seed 1, 1,000 episodes: walk
1.00 (slot 0 on 100% of steps), grasp 0.79 (86%), listen 0.61 (93%), read 0.55 (86%), write 1.00
(100%). `test_brain.mjs` runs 1,000 free-play episodes per seed and holds each kept scene to the
kept bar. On seeds 1-3, free play scored grasp 0.85 / 0.85 / 0.80, listen 0.70 / 0.77 / 0.67,
read 0.59 / 0.83 / 0.53 and write 1.00 on all three, against the one-skill runs' grasp
0.84 / 0.86 / 0.86, listen 0.69 / 0.78 / 0.56, read 0.61 / 0.85 / 0.51. A task-blind greedy
rule (greedy wherever `max pi > 0.5`) instead of the per-skill list is an untested hypothesis.

## Teach mode: the viewer as teacher (#36)

`world.teach({objects: [{pos: [x, y], letter: 0-2} or {pos, color: 0-2}], tone: 0-2 or -1}, learn)`
replays the viewer's room every episode, with the creature dropped somewhere clear of the
objects. The target is the first object the tone names. A cube's letter or a ball's colour counts,
and grading follows the listen and read rules. It runs on the perform-mode machinery: the
curriculum, success windows and episodic store are untouched, and actions are sampled. With
`learn = true` (the page's default, "It learns from this") the weights do change. `world.reward(r)`
adds `r` to the next step's reward, so it reaches the brain only through the TD error, as food
does. It works in every mode. On the page, picking **Teach** shows a row to choose what a floor
click drops (a click on an object takes it away, six at most), to play a tone, and to clear the
room.

`test_brain.mjs` checks the mechanics on each graduated seed: the room and target are the viewer's,
the creature never starts on an object, `reward(1)` makes that step's dopamine exactly 1 higher,
and with learning on the weights change but the curriculum does not. It prints the fetch rates
and holds them to no bar. Here is why. A single fixed room depends on its layout far more than the
random rooms the brain trained in. Learning off, 300 tries per room, on graduated seeds 1 / 2 / 3
(2026-10-13):

| Room | Seed 1 | Seed 2 | Seed 3 |
|---|---|---|---|
| Lone T cube at (2, 6), low tone | 0.98 | 0.96 | 0.31 |
| Lone T cube in a corner (1, 1) | 0.93 | 0.83 | 0.14 |
| T, L, X spread out, tone names L | 0.34 | 0.92 | 0.92 |
| Same room, tone names T | 0.91 | 0.79 | 0.13 |
| T, L, X in a row at y = 6, tone names X | 0.45 | 0.72 | 0.46 |
| Red, green, blue balls, tone names green | 0.66 | 0.82 | 0.51 |
| Read in random rooms (perform) | 0.56 | 0.75 | 0.49 |

Averaged over these rooms, the rate is close to the random-room read rate. A single room swings
from 0.13 to 0.98, though, even for one cube with nothing to confuse it with. Each room is one fixed
set of views, so a policy that turns the same way at the same view either always reaches the cube
or never does. Random rooms average that out. So the issue's check ("drop a T cube, play its tone,
watch it fetch") holds on seeds 1 and 2 and fails on seed 3 in these rooms, until it is taught.
With learning on in that room, the seed 3 lone-T-cube rate (scored with learning off, 300 tries)
went from 0.31 to 0.70 after 100 taught tries, 0.90 after 400 and 0.93 after 1,400. Read in random
rooms stayed close to where it was: 0.48, 0.39 and 0.45 after those three, against 0.49 before.
That is one seed and one room, so the size of the cost to other rooms is not established.

## Inferred context: one model, no task index (#60)

Until 2026-10-13 the brain was handed the stage index, which picked its gate row. Now nothing in
`Brain` is sized or indexed by task. `World.context()` returns `brain.infer(z)`, where `z` is the
running max over the episode of `scene(x)`, five thresholded channels. `infer` picks the used slot
whose prototype is within `GAINS.vigilance` (0.35) of `z` on every channel, the nearest if several
are, otherwise a free slot. `commit(z)` runs once per training episode: `z` joins that prototype
(rate 0.05) or founds a new one. With every slot used it first reclaims one used fewer than
`GAINS.minUses` (20) times, and only then merges into the nearest. Perform mode commits nothing.

`test_brain.mjs` checks the design statically (no `STAGES` in `Brain`, no `encode` call is passed
the task, `context()` reads no task field) and with a spy: every live `encode` gets the slot `infer`
just returned. Over the 4,000 graduated episodes, each kept skill must end at least 95% of its
episodes in one slot and spend at least 70% of its steps there, and the four skills must use four
different slots. Perform mode must leave the prototypes and use counts unchanged.

`node game/world/sweep.mjs --arms rehearse30 --jobs 6`, seeds 1-10, 2026-10-13:

| | All stages learned | Kept every skill above the test's bars | Episodes to graduate (mean) | Write stage | Kept grasp / listen / read / write |
|---|---|---|---|---|---|
| Told the task (before, 2026-10-12) | 10/10 | 9/10 | 18,202 | 8,773 | 0.82 / 0.69 / 0.55 / 0.66 |
| Infers the task | 9/10 | 9/10 | 16,515 | 10,089 | 0.87 / 0.70 / 0.59 / 0.65 |

Slot use over the 9 that graduated: the share of episodes ending in the skill's own slot is 1.000
for grasp, listen and write and 0.999 for read. The share of steps there is 0.82 (grasp), 0.95
(listen), 0.90 (read) and 1.00 (write); the opening steps run under another slot until the cue
arrives (grasp starts out looking like walk). All 9 use four distinct slots, and 5 to 7 of the 8
slots end up used: one per skill plus walk, and on 5 seeds one or two strays holding 1 to 124
episodes whose summary missed a channel (a read episode that never fixated a letter). Seed 8 never learns to read within 20,000 episodes. Its inference is right
(99.6% of read episodes land in the read slot); read stays at 0.34, so it is the random gate
mask, as the arena run found for its seed 10. The two rows differ in their random draws (8 gate
rows instead of 5), so the 9 vs 10 is within seed variance, not a measured cost.

Honest limits:
- The thresholds (white > 0.3, colour > 0.1, tone > 0.5, fovea > 0.1) were picked knowing the five
  scenes. A continuous `z`, and thresholds x0.5 and x1.5, are the A/B still to run.
- The board bit still means "task is write" until a second board task exists.
- The action set comes from the body and development, not the mode (#61): pen at the board
  (`world.board`, set by the world when it puts the creature there), otherwise the gait habit
  (legs reset by reflex, push or grasp) once the brain is past stage 0, otherwise the full body set.
  Reward and time limit still branch on the mode: they are the world's rules, not the brain.
  Training never replays walk, so the habit is off exactly on walk episodes: `test_brain.mjs 1 2 3`
  prints the same output as before, line for line (2026-10-13). Walk on a graduated brain
  (perform, free play) now runs under the habit: `perform.mjs --seed N walk` scores 1.00 on seeds
  1-3 both sampling and greedy (was 0.99 / 0.99 / 0.79 sampling, 1.00 greedy).
- Saves were version 4 here (they hold `proto` and `uses`; version 5 adds the SI record, #56). `World.migrate` (#63) loads older and
  smaller ones: a version 3 save's five told gate rows become five slots whose prototypes are the
  scene codes of their stages, with 50 uses each; a save with fewer slots than `GAINS.slots` gets
  free rows appended; a save with fewer stages gets empty windows, and a graduated one resumes at
  the first new stage. `fixtures/v3-seed1.json` (seed 1, trained to graduation by the told-gate
  code, saved without its episodic store) still reads at 0.80 after migrating, with 80% of its
  read steps in slot 3. A save at 8 slots performs identically at 12. `sweep.mjs` now prints, per
  seed, the slots in use with their counts, each skill's step share, and its reclaims and merges
  (seeds 1-2: none).
- Saves carry a `meta` model card (#55), and every graduated seed in `sweep.mjs` now goes
  through a real save and load: each row holds the save's perform-mode scores and git commit.
  Re-run 2026-10-13 (`--arms rehearse30 --jobs 6`): the same 9/10 passed, 9/10 kept, 16,515
  episodes, kept 0.87 / 0.70 / 0.59 / 0.65 as above, so saving changes nothing. Perform mode
  (100 episodes per skill, mean over the 9 seeds): walk 1.00, grasp 0.90, listen 0.72, read 0.60,
  write 0.86. Write is 1.00 on five seeds and 0.67-0.72 on four. A save with its store is about
  0.64 MB, and scoring adds about 0.7 s to each save.

All learning rates, costs and sizes in `GAINS` are game gains: tuning knobs, not measurements. The
claims the page marks as established are that dopamine signals reward prediction error, that
plasticity needs a trace plus a neuromodulator, and that replay protects old memories. That this stack
is enough for a real brain's version of these skills is a hypothesis.

## Reversal: does surprise find a hidden context? (#65, #106)

`node game/world/reversal.mjs [seeds] --arms off,surprise,surprise+replay,off+replay,surprise+slots3 --out run.json`.
A brain learns walk, grasp and listen, then plays eight blocks of 300 episodes that alternate
"listen, reversed" (same scene, each tone names the next colour) and listen, reversed first.
Arms: surprise switching (`GAINS.surprise` 3) on or off, 30% rehearsal of earlier skills during the
blocks or none, and 8 context slots or 3 (`slots3`: walk, grasp and listen fill them, so the
reversed rule finds none free). Metrics were fixed before the run: success per block; success over
the first 50 episodes of blocks 3-8 (a rule seen before: savings); retention (that, for listen
only); episodes until the last 20 reach the pass mark 0.7 (capped at 300); a slot change after
episode 50 of a block (a false switch, the rule has not changed there); and detection (a slot
change in a block after a rule change). Seeds 1-10, 2026-10-24, all 50 runs learned listen. Paired
sign-flip p against `off`, n 10. Full per-seed file:
[research/results/reversal-2026-10-24.json](../../research/results/reversal-2026-10-24.json).

| Arm | Reverse blocks reaching 0.7 | Success reverse / listen | Return first-50 | Listen retention | Detection | False switches per block | Slots used |
|---|---|---|---|---|---|---|---|
| off | 0/40 | 0.16 / 0.53 | 0.28 | 0.40 | 0.07 | 0.15 | 3.4 |
| surprise | 3/40 | 0.22 / 0.40 | 0.29 (p 0.72) | 0.38 (p 0.27) | 0.30 (p 0.06) | 2.3 (p 0.13) | 4.8 |
| surprise + replay | 0/40 | 0.16 / 0.54 | 0.33 (p 0.053) | 0.49 (p 0.012) | 0.76 (p 0.002) | 3.9 (p 0.002) | 7.5 |
| off + replay | 0/40 | 0.15 / 0.57 | 0.32 (p 0.11) | 0.50 (p 0.016) | 0.10 (p 0.50) | 0.5 (p 0.50) | 5.7 |
| surprise, 3 slots | 0/40 | 0.09 / 0.59 | 0.31 (p 0.46) | 0.51 (p 0.043) | 0.01 (p 1.0) | 0 | 3.0 |

- **No savings.** No arm does better on its first 50 episodes back in a rule it has seen than the
  off arm (0.28-0.33, all p > 0.05). The reversed rule almost never reaches the pass mark within a
  block (3 of 200 blocks over all arms).
- **Surprise alone hurts listen**: it adapts on fewer blocks (0.29 vs 0.48 of all blocks, p 0.016)
  and takes 34 more episodes to adapt on return blocks (p 0.025). It moves the reversed rule to a
  new slot, but that slot then also wins some listen episodes.
- **With replay, surprise detects the change** (0.76 of blocks, p 0.002) but also switches when
  nothing changed (3.9 false switches per block, p 0.002), and fills 7.5 of 8 slots.
- **The retention gain is replay's, not surprise's**: off + replay keeps listen as well (0.50) as
  surprise + replay (0.49).
- **Exhausted slots** (3 slots) turn surprise off in effect: no switches, and listen is kept best
  because nothing competes with its slot; the reversed rule is learned worst (0.09).

Limits: replay arms play extra rehearsal episodes on top of the 300 scored per block, so they get
more total training; during reversed blocks rehearsal may also play listen. One surprise threshold
(3). The 0.7 pass mark is listen's.

**Noisy cues (#135).** `GAINS.toneNoise` replaces the tone with a random one in 10% or 20% of
episodes, in the blocks only, so each seed's arms start the blocks from the same brain. The
prediction fixed before the run was that noise would raise surprise's false switches. Seeds 1-10,
same metrics, paired against `off` (no noise):
[research/results/reversal-noise-2026-10-24.json](../../research/results/reversal-noise-2026-10-24.json).

| Arm | Success reverse / listen | Return first-50 | Listen retention | Blocks adapted | Detection | False switches per block |
|---|---|---|---|---|---|---|
| off, no noise | 0.16 / 0.53 | 0.28 | 0.40 | 0.48 | 0.07 | 0.15 |
| off, noise 10% | 0.15 / 0.52 | 0.30 | 0.42 | 0.46 | 0.10 | 0.33 |
| off, noise 20% | 0.14 / 0.48 | 0.27 | 0.39 | 0.46 | 0.09 | 0.57 |
| surprise, no noise (above) | 0.22 / 0.40 | 0.29 | 0.38 | 0.29 | 0.30 | 2.3 |
| surprise, noise 10% | 0.23 / 0.38 | 0.29 | 0.36 | 0.19 (p 0.008) | 0.27 | 2.6 (p 0.031) |
| surprise, noise 20% | 0.20 / 0.34 | 0.24 (p 0.086) | 0.29 (p 0.012) | 0.15 (p 0.004) | 0.34 (p 0.008) | 1.9 (p 0.031) |

- **The prediction failed**: surprise's false switches did not rise with noise (2.3, 2.6, 1.9).
  They are high with or without noise; noise only adds its own cost.
- **Noise hurts surprise more than it hurts the plain learner.** Without surprise, 20% noise lowers
  overall success a little (0.31 vs 0.35, p 0.002) and leaves retention alone (0.39). With
  surprise it cuts listen retention to 0.29 (p 0.012 against `off`) and the share of blocks that
  reach the pass mark to 0.15.

## Baselines: what does learning add? (#118)

`node game/world/baselines.mjs [seeds] [--creature] [--out run.json]`. `env.mjs` is a common
interface to the World: an agent gets the creature's observations (`World.sense()`), may only
choose actions its body allows, and gets the World's rewards and time limits, nothing else
(`test_env.mjs` checks this in CI). Every arm is scored in perform mode with the gait reflex on,
300 episodes per skill. The heuristic reads only the observation: it turns toward what stands out
on the retina, grasps when an object fills the centre, and draws two different strokes at the
board. It was tuned on seeds 101-103. Seeds 1-5, 2026-10-24:
[research/results/baselines-2026-10-24.json](../../research/results/baselines-2026-10-24.json).

| Arm | walk | grasp | listen | read | write | Training steps |
|---|---|---|---|---|---|---|
| random | 0.99 | 0.18 | 0.15 | 0.15 | 0.06 | 0 |
| heuristic (engineered) | 1.00 | 1.00 | 0.32 | 0.32 | 0.07 | 0 |
| creature (learned) | 1.00 | 0.88 | 0.65 | 0.57 | 0.94 | 637,000 (466,000-885,000) |
| actor-critic, backprop (learned) | 1.00 | 0.72 | 0.30 | 0.26 | 1.00 | 625,000 (125,000 per skill) |
| actor-critic, 4x budget | 1.00 | 0.82 | 0.62 | 0.70 | 1.00 | 2,500,000 (500,000 per skill) |

- **Walk is solved by the reflex**, not by learning: random actions walk 99% of episodes once the
  gait reflex is on. Walk measures only the first stage's learning, when the reflex is off.
- **Grasp: a ten-line heuristic beats the creature** (1.00 vs 0.88 on every seed).
- **Listen, read and write are where learning shows**: the heuristic grasps the nearest object
  (about 1/3) and draws a right letter 1 time in 15; the creature roughly doubles the first two and
  writes 94% right. With 5 seeds the smallest possible sign-flip p is 0.062, so none of these
  differences reaches p < 0.05 on its own.
- **A conventional deep-RL learner** (`node game/world/rl.mjs [seeds] [--budget STEPS] [--out run.json]`):
  an actor-critic MLP (107 inputs, 64 tanh units, a softmax over the allowed actions and a value),
  trained by backprop and Adam after every episode on Monte Carlo returns, through `env.mjs` like
  the other arms. It gets a fresh network per skill, which is easier than the creature's task (one
  brain, never told the skill). Learning rate 0.003 and entropy bonus 0.03 were picked from
  {0.0003, 0.001, 0.003} x {0.01, 0.03} by mean success over grasp, listen, read and write on
  seeds 101-103 at 125,000 steps; scored on separately seeded rooms with learning off.
  [research/results/rl-baseline-2026-10-24.json](../../research/results/rl-baseline-2026-10-24.json),
  [4x budget](../../research/results/rl-baseline-500k-2026-10-24.json).
- **At the creature's step budget the backprop learner is behind on the tone tasks**: listen 0.30
  and read 0.26 vs the creature's 0.65 and 0.57 (creature ahead on 5 of 5 seeds, sign-flip p 0.062
  each, the smallest possible with 5 seeds), no better than the heuristic. It writes perfectly.
- **With four times the steps it catches up**: listen 0.62, read 0.70, grasp 0.82. So the
  creature's lead is sample efficiency at this budget, not something backprop cannot learn here;
  neither arm reaches the heuristic's grasp.

### Shared-network conventional RL comparator (partial #153)

`node game/world/rl_multitask.mjs 1 2 --budget 125000 --episodes 300 --schedule interleaved --out run.json`
uses **one** backprop-trained actor-critic across walk, grasp, listen, read and write,
reusing exactly the same `ActorCritic` implementation as the per-skill baseline.
The agent receives only the sensed observation and legal actions (not the task index,
reward rule or any privileged context). Training is round-robin by episode (or blocked
with `--schedule blocked`), with at least `--budget` environment steps for
each skill; terminal episodes may overshoot. Other arms in the runner are the existing
five separate networks, random, heuristic and optional `--creature`.
`--match-creature` (with `--creature`) uses the creature's measured training
step count divided by five as the budget for each conventional skill.

The shared arm has roughly one-fifth of the separate arm's parameter and optimizer
storage, but comparisons remain non-identical: conventional backprop, single
feedforward hidden layer with no recurrent memory, distinct learning schedules and
different training/adaptation objectives. Do not treat this as evidence of transfer
or of human-level learning. Frozen scoring uses a different environment seed;
**no held-out layout, reversal, or new-letter tests have been implemented for
this baseline yet** (still open in #153). `node game/world/test_rl_multitask.mjs` is only
a cheap deterministic integration test.

**Result (seeds 1-5, 2026-11-11, commit 4eba435), each conventional skill given one fifth of
that seed's creature training steps** (93,162 to 177,001 per skill; `--creature --match-creature`):
[interleaved](../../research/results/rl-multitask-interleaved-2026-11-11.json),
[blocked](../../research/results/rl-multitask-blocked-2026-11-11.json). Frozen success over
300 episodes per skill, mean of 5 seeds:

| arm | walk | grasp | listen | read | write |
|---|---|---|---|---|---|
| creature (one brain, no backprop) | 1.00 | 0.84 | 0.67 | 0.57 | 0.94 |
| five separate networks | 1.00 | 0.59 | 0.28 | 0.21 | 1.00 |
| one shared network, interleaved | 1.00 | 0.03 | 0.09 | 0.13 | 1.00 |
| one shared network, blocked | 0.40 | 0.31 | 0.21 | 0.31 | 1.00 |
| heuristic | 1.00 | 1.00 | 0.33 | 0.33 | 0.07 |
| random | 0.99 | 0.18 | 0.14 | 0.14 | 0.06 |

- **One shared backprop network does worse than five separate ones at this budget.** Interleaved
  it falls below random on grasp, listen and read (0.03, 0.09, 0.13); the separate networks beat
  it on grasp and listen on 5 of 5 seeds (sign-flip p 0.062, the smallest possible with 5 seeds).
- **Trained in blocks it forgets the first skill**: walk drops to 0.40 (it is 1.00 in every other
  trained arm), the usual catastrophic forgetting of a network trained on one task after another.
- **The creature is ahead of both shared arms on grasp, listen and read on 5 of 5 seeds**
  (p 0.062 each). The shared network writes at 1.00, the creature at 0.94.
- Limits: 5 seeds, one architecture (64 tanh units, no memory) with hyperparameters tuned for
  the per-skill arm, and in-distribution scoring only. This is a baseline at one budget, not
  evidence that backprop cannot learn the shared task.

## Held-out: what carries over to rooms, rules and letters it has not seen? (#105)

`node game/world/heldout.mjs [seeds] [--adapt N] [--out run.json]`. Splits were fixed in the
script before any run and nothing was tuned on them; `test_heldout.mjs` (CI) asserts that they are
disjoint, that every room stays in its split, and that frozen scoring changes nothing in the brain.

`node game/world/test_continual_live.mjs` is an additional cheap live checkpoint regression:
it pins the archived v3 checkpoint identity and its deterministic 80/100 read score,
checks frozen evaluation on disjoint train/eval layouts without learning, verifies
save/load behavior, and intentionally injects an evaluation-time weight-update error
to ensure the check fails. This catches some unexpected model drift, **not** transfer
improvement. The full multi-seed experiments below remain necessary.

- **Layout**: the quadrant the target object stands in. Training uses train rooms only (quadrants
  0 and 1); dev is quadrant 2, eval quadrant 3.
- **Tone mapping**: trained on listen (tone t names colour t), evaluated on "listen, reversed"
  (tone t names colour t + 1), which differs on every tone.
- **Glyphs**: copy is trained on T, L and X, evaluated on Γ, ⊥ and 7.

The pretrained arm learns the curriculum (and copy, for glyphs) and is scored with learning off
(zero-shot), then trains 2,000 episodes on the new task with no rehearsal (bounded adaptation), and
is scored again on the new task and on the skill it came from (forgetting). The scratch arm is a
fresh brain of the same seed with the same 2,000 episodes. Seeds 1-10, 2026-10-24; seed 5 did not
learn read and seed 7 did not learn copy (both kept in the file as failed runs), so the means are
over 8 seeds. Paired sign-flip p against scratch:
[research/results/heldout-2026-10-24.json](../../research/results/heldout-2026-10-24.json).

| Axis | Train | Held out, frozen | After 2,000 episodes | Scratch, 2,000 episodes | Source skill before -> after |
|---|---|---|---|---|---|
| Layout: grasp / listen / read | 0.85 / 0.65 / 0.54 | eval 0.84 / 0.65 / 0.53 (dev 0.83 / 0.64 / 0.52) | - | - | - |
| Tone mapping (reversed listen) | listen 0.65 | 0.06 (scratch untrained 0.09, p 0.023) | 0.12 | 0.50 (p 0.008) | listen 0.65 -> 0.06 |
| Glyphs (new letters) | copy 0.88 | 0.00 (untrained 0.06, p 0.008) | 0.41 | 0.29 (p 0.66) | copy 0.88 -> 0.36 |

- **New room layouts cost nothing** (gaps -0.01 to -0.005, intervals spanning 0): the senses are
  egocentric, so a target in an unseen quadrant looks like one in a seen quadrant.
- **A new tone mapping is negative transfer.** Frozen, the trained brain follows the old rule and
  does worse than an untrained brain. With 2,000 episodes it reaches 0.12 against scratch's 0.50, and it loses
  listen (0.65 to 0.06). The old habit is both an obstacle and erased.
- **New letters: no zero-shot transfer** (0 of 8 seeds draw any new letter right with learning off),
  and no reliable gain after adaptation (0.41 vs 0.29, p 0.66), at the cost of most of copy. This
  matches "New letters" above.

The [executed ten-seed M0c study](../../research/m0c-ten-seed-evidence-2026-11-17.md) reports **0% heldout physical delivery by the current flat Brain learner** on legacy and two structural stress directions, versus **100% by a supplied public-sensor maze heuristic**; this is a negative learning result, not demonstrated generalization.

[Executed ten-seed calibration](../../research/m0c-fixed-calibration-results-2026-11-17.md): Brain repeated-task delivery 5.00% to 9.17% (paired improvement CI spans zero), versus 0.83% to 100% for public tabular Q. This is a diagnostic learning gap, not independent structural transfer.

The [executed 10-seed native Brain credit audit](../../research/m0c-sensory-credit-results-2026-11-18.md) measured 97.5% delivery on a *different* two-action task, 10.0% on a three-action task, 0% without previous-step eligibility traces and 2.5% without critic bootstrap; these do not prove independent transfer or isolate all confounds.

## M0c causal credit and sensory audit (#112/#153)

Six controlled native Brain arms test its direct observation channels, policy entropy,
goal-counterfactual sensitivity, terminal/bootstrap credit, and an explicit no-reward
control on repeated two- and three-step pickup/delivery tasks. **No backprop** is
introduced. This is a mechanism diagnostic, not a structural transfer claim.

```bash
node game/world/test_stateful_credit_probe.mjs
node game/world/stateful_credit_probe.mjs 1 2 3 --checkpoints 0,250,1000,4000 --repeats 12 --out /tmp/credit.json
python research/result_schema.py --check /tmp/credit.json
```

See the [preregistered adversarial protocol](../../research/m0c-sensory-credit-audit-2026-11-18.md).

## M0c fixed-task learning diagnosis (#112/#153)

To diagnose zero heldout delivery, use the backprop-free learner and public-state Q
on a **single repeated** pickup–east–drop task. Compare native reward,
exploration, supplied goal-distance feedback shaping, zero feedback, and random.
This is a learnability calibration, **not a transfer benchmark**.

```bash
node game/world/test_stateful_calibration.mjs
node game/world/stateful_calibration.mjs 1 2 3 --checkpoints 0,250,1000,4000 --repeats 12 --out /tmp/m0c-calibration.json
python research/result_schema.py --check /tmp/m0c-calibration.json
```

See the [reproducible calibration protocol](../../research/m0c-fixed-calibration-protocol-2026-11-17.md).

## Structural transfer stress (M0c, #110/#112)

Run ten-seed, frozen heldout construction baselines with independently sampled
**scattered obstacles → barrier corridor** or the reverse direction. Both
families use variable starting positions, public sensory observation, the same
six primitive actions, and a separately audited **offline** BFS feasibility
filter. This tests changes in authored obstacle topology within a 5×5 toy
world, not biological/general intelligence.

```bash
node game/world/test_stateful_structural.mjs
node game/world/stateful_construct_controls.mjs 1 2 3 --protocol scattered-to-barrier --train-steps 2500 --train-tasks 32 --dev-tasks 16 --eval-tasks 16 --repeats 2 --out /tmp/m0c-stress.json
python research/result_schema.py --check /tmp/m0c-stress.json
```

See [dated research protocol](../../research/m0c-structural-transfer-protocol-2026-11-17.md)
and [ten-seed evidence workflow](../../.github/workflows/m0c-evidence.yml).
**The legacy generator is preserved** for regression comparison.

## Same-environment public-observation controls (M0c, #112/#153)

The legacy stateful acquire–carry–place environment now has **same-simulator**
flat Brain, goal-masked Brain, tabular-Q absolute/relative, uniform-random and
public-sensor maze-heuristic controls. All use the same six primitives,
`stateful_construct.mjs` observations/transitions/rewards, and a per-trained-arm
exact primitive-decision budget. The Q table and heuristic see only public
observations; the relative-Q representation and grid pathfinding are
**engineered inductive biases**, not learned by Brain.

```bash
node game/world/test_stateful_construct_controls.mjs
node game/world/stateful_construct_controls.mjs 1 2 3 --train-steps 10000 --train-tasks 32 --dev-tasks 16 --eval-tasks 16 --repeats 2 --out /tmp/m0c.json
python research/result_schema.py --check /tmp/m0c.json
```

The runner reports full task-structure fingerprints, duplicate counts,
source/development/goal-pair-held-out success, real environment actions,
failed attempts and model-size estimates in `brain-result/1`. Its fixed
start/four-obstacle templates are **not** a sealed stress generator or
evidence of independent composition. Scientific success on new structural
families is not established. See the [M0c research note](../../research/m0c-stateful-construction-controls-2026-11-17.md).

## Backprop-free construction policy pilot (#112, research baseline)

`construct_learner.mjs` reuses the *actual Brain World local three-factor actor-critic*
as a goal-conditioned pen policy. A supplied sensor map shows required 5x5
cells, symmetry, stroke budget and marks already drawn; the policy chooses
between the six supplied strokes and a supplied **submit** action (using
the grasp action index). The verifier supplies only terminal success/failure
reward. This is a separate experimental task interface; it does not modify
Brain World's main curriculum or provide the creature with an oracle solution.

```bash
node game/world/test_construct_learner.mjs
node game/world/construct_learner.mjs 1 2 3 --train-steps 10000 --train-tasks 64 --eval-tasks 30 --repeats 5 --out /tmp/construction-learner.json
python research/result_schema.py --check /tmp/construction-learner.json
```

The arms are an unchanged `learning-off` network, a `goal-masked` learner,
a goal-conditioned `learner`, and a `random-valid` syntactic control.
The three network arms are compared at approximately matched total training
decisions (episode-boundary overshoot is reported); `random-valid` requires
no training. Frozen, disjoint training and evaluation task families are both
scored; the script hashes the actor/critic before and after frozen evaluation.
This is a **pilot, not a confirmed transfer result**. The learned policy has
no compositional skill hierarchy, mistake-memory retrieval, planning or
creativity claim. Do not tune it on the frozen evaluation tasks.

### Controlled pretraining versus scratch adaptation (experimental)

The `construct_transfer.mjs` **pilot** extends the goal-conditioned baseline with
a disjoint *adaptation* task list and a distinct held-out *final evaluation*
task list from the same previously unseen constraint families. It reports
separate pretraining, adaptation and frozen-evaluation decision budgets for
\`pretrained\`, \`scratch\`, \`goal-masked\`, \`frozen\` and \`random-valid\`.
Scoring freezes weights and restores the training RNG stream. These are
**not** sealed stress-test results or evidence of general skill composition.

```bash
node game/world/test_construct_transfer.mjs
node game/world/construct_transfer.mjs 1 2 3 --train-steps 10000 --adapt-steps 2000 --train-tasks 64 --adapt-tasks 12 --eval-tasks 30 --repeats 5 --out /tmp/construct-transfer.json
python research/result_schema.py --check /tmp/construct-transfer.json
```

Do not optimize against the final held-out instances; use a separately
defined development set. Report total pretraining **plus** adaptation decisions
when comparing to scratch, as well as adaptation-only differences. A positive
pilot is insufficient for the registered compositional-transfer acceptance
criteria: it still needs independent stress generators, exact-memory-only and
shared-network backprop controls, larger paired seeds and uncertainty bounds.

## Construction tasks (#110)

`construct.mjs` is a task suite, not a trained arm: draw with the six pen strokes under constraints
(cover listed pad cells, keep a left-right / up-down / half-turn symmetry, stay inside a stroke
budget) instead of copying one letter. Generation is seeded and deterministic; every task is
solvable by construction, many have several valid drawings (`distinct`), and impossible budgets are
dropped, never repaired. Train and eval use disjoint constraint combinations (eval holds out half-turn
symmetry and the covers-plus-symmetry pairings). The pen strokes and pad are supplied; the validator,
generator and solution oracle are engineered; nothing is learned here (`PROVENANCE`).
`test_construct.mjs` covers determinism, split disjointness, impossible constraints, degenerate
drawings (empty, repeated, over budget, unknown) and a vertical-flip equivariance check. No creature
result yet: scoring the backprop-free creature on these tasks is the next step.

## Candidate recombination and novelty (#111)

`novelty.mjs` scores engineered arms on the held-out #110 tasks at a matched budget of 8 validator calls per task (10 seeds, 30 tasks each, budget fixed before the run). Novelty counts only candidates that pass the validator, are a new picture up to pad symmetry, and are not in the library of prior solutions, so noise, repeated strokes, reorderings and mirrored copies score zero (`test_novelty.mjs`). **No creature is scored yet**; the search arm is engineered (graded penalty, one-stroke mutation) and sets the bar a learned one must clear.

| arm | valid per task | novel per task |
|---|---|---|
| random | 1.03 | 0.27 |
| retrieval (library replay) | 1.72 | 0.00 |
| search (mutate retrieved) | 1.77 | 0.49 |

**Adversarial finding (2026-11-12): these legacy figures are NOT a fair-search result.**
The random arm samples illegal stroke IDs, repeats and over-budget drawings, while
the search arm uses additional graded constraint-penalty queries without charging them
to its eight validator calls. Retain the historic artifact for audit, not as proof
of a novelty gain over a valid or equal-information baseline.

A corrected, separate **matched-candidate benchmark** is available:

```bash
node game/world/test_novelty_fair.mjs
node game/world/novelty_fair.mjs --tasks 30 --budget 8 --out /tmp/novelty-fair.json
python research/result_schema.py --check /tmp/novelty-fair.json
```

Every arm uses exactly eight validator evaluations per task. `random-valid`
samples legal unique stroke sets within the budget; `retrieval` replays the
same training-solution library; `mutate-blind` mutates its examples without
using feedback; `search-binary` adapts to the charged yes/no verifier; and
`search-graded` additionally receives a numerical constraint penalty for
those same eight candidates. **Graded feedback calls are reported separately
and cannot be credited as a fair information-equivalent advantage**.
The runner records per-candidate audit traces and exports `brain-result/1`.
This is still engineered search, not a learned creature. The 63-drawing search
space remains a regression toy rather than an open-ended creativity test.

The implementation and adversarial research gates are documented in
[the implementation plan](../../research/adversarial-implementation-plan.md).

## Navigation: hard rooms (#108)

`node game/world/navigation.mjs [seeds] [--arms a,b] [--out run.json]`. A frozen suite of 40 hard
rooms: the target in a corner and a distractor near the line from the centre, where the creature
starts, to the target. 20 rooms (suite seeds 1000-1019) may be used for tuning; 20 others
(2000-2019) are unseen layouts. `test_navigation.mjs` pins the suite's hash, so a change to the
suite fails CI. Each arm learns the curriculum on ordinary random rooms with the same budget, then
plays every suite room with learning off, as listen and as read, with each tone, 5 episodes each.
Measured per episode: success, wrong grasp, timeout, a loop (the heading turned a full circle or
more, net) and collisions per step (a push that moved less than half a stride). Seeds 1-5,
2026-10-24: [research/results/navigation-2026-10-24.json](../../research/results/navigation-2026-10-24.json).

| Arm | Success tune / unseen | Wrong | Timeout | Loops | Collisions per step |
|---|---|---|---|---|---|
| default | 0.24 / 0.19 | 0.24 | 0.56 | 0.57 | 0.26 |
| timeoutBootstrap (#54) | 0.29 / 0.23 (p 0.25 / 0.31) | 0.20 | 0.57 | 0.51 | 0.29 |
| orient reflex (#83) | listen not learned on 5/5 seeds | - | - | - | - |

(Wrong, timeout, loops and collisions on unseen rooms.) Hard rooms cut listen and read from about
0.6 to 0.2: most failures are timeouts, and more than half of the episodes include a full circle.
Neither change helps reliably; the orienting reflex fails training, as in "Innate prior". Each run
lists its rooms with no success at all (`failingRooms`) as regression scenarios.

## Jointed legs: torque and a pattern generator (#38)

Two optional bodies replace the two discrete leg states (forward or back); the discrete body stays
the default and the CI body.

- **Torque** (`GAINS.joints`, `?legs=joints`, `World.limbs`): each hip has an angle and a velocity
  with damped dynamics. A push or a lift is a torque on one hip; a hip swinging back propels the body.
- **Pattern generator** (`GAINS.cpg`, `?legs=cpg`, `World.cpgStep`): one phase oscillator drives
  both hips in antiphase, hip i = amp i × cos(phase + iπ), advancing 0.75π per step. The actor
  never sets a joint: a push drives one side (amp 1), a lift stops it (amp 0), and amplitudes halve
  every step, so a side swings only while it is driven. That rhythm generators in the spinal cord
  make the gait and the brain modulates it is established (Ijspeert 2008); this two-oscillator
  version is a sketch of the idea, not a model of a spinal circuit.

At the rate used, uniform random actions walk fast enough in none of 200 walk episodes
(`test_brain.mjs` checks it). A full half cycle per step (π) was tried first and dropped: random
actions walked often enough there that walk passed with little to learn. Seeds 1-5, 2026-10-25, `sweep.mjs 1 2 3 4 5 --arms rehearse30,joints,cpg`:
[research/results/legs-2026-10-25.json](../../research/results/legs-2026-10-25.json).

| Body | Walk episodes, seeds 1-5 | All five passed | All episodes (passed) | Kept read |
|---|---|---|---|---|
| Discrete (default) | 99, 125, 91, 103, 151 | 5/5 | 16,249 | 0.60 |
| Torque | 864, 727, 605, 660, 690 | 4/5 | 20,365 | 0.43 |
| Pattern generator | 50, 50, 56, 52, 50 | 4/5 | 22,082 | 0.47 |

- **Walk is easiest with the pattern generator**: 50 episodes is the shortest a stage can pass, so
  it learns in the first window. The rhythm is given; only "keep both sides driven, turn off a
  wall" is learned. Paired against the discrete body: -59 episodes, p 0.125 with n 4 (the
  smallest p a 4-seed sign-flip test can give).
- **The later stages do not get easier.** Both jointed bodies failed read on seed 2 within 20,000
  episodes, and on the seeds that passed took more episodes overall than the discrete body
  (+4,245 torque, +5,961 pattern generator, p 0.375 and 0.250, n 4). Five seeds cannot tell those
  costs from noise. Why later stages are slower is #95.

## Grid retina: rays in two dimensions (#94)

Issue #94 asked for a richer visual input than 15 rays, while the test stays headless and
deterministic. `GAINS.retina = "grid"` (page `?retina=grid`) gives a new brain 5 rows of 15 rays. The
default stays `"rays"` and draws nothing new: a 20,000-step run of seed 1 saves the same brain (same
hash, apart from the model card and the new `retina` field) as before the change.

**How it works.**
- **Rays in elevation.** The rows tilt the 15 rays by +0.35, +0.175, 0, −0.175 and −0.35 rad. The room
  gets heights (`GRID`): the eye at 0.45, walls 1.0 tall, objects as upright cylinders 0.75 tall. A
  tilted ray sees the nearest object if it meets it within its height, else the floor if it comes down
  first, else the wall if it is below the top, else nothing. The floor reads 0.1 grey (walls 0.2), and
  nothing reads 0. Brightness falls with horizontal distance, as on the 15-ray retina. So an object
  straight ahead fills all five rows when near, and only the middle row when far. The bottom rows show
  the floor, and the top rows go black away from the walls.
- **The middle row is the old retina,** in the same place in the input vector. The 180 new inputs come
  after the fovea memory (`retinaIndex`). So the scene summary that picks the context slot and the
  orienting reflex read the same numbers with either retina.
- **2-D patches.** A retina unit reads one 2 × 2 window of neighbouring rays, in all three colours,
  instead of two neighbouring rays. The window's row is drawn only on the grid, so the 15-ray brain
  draws exactly what it always drew.
- **Saves.** The grid brain has 287 inputs instead of 107, so it is a different brain, not a migration.
  A save records `retina`. A save without it (from before #94, the v3 fixture too) loads as `"rays"`,
  and `fromJSON` builds the brain the save names; the episodic store is sized to match. A save that
  names the wrong retina for its weights, or an unknown one, is rejected. On the page, the retina panel
  shows the 5 rows.
- **Test.** `test_brain.mjs` checks the shapes. In three rooms the middle row must equal the 15-ray
  retina. Every retina unit must read one 2 × 2 window, and the windows must cover the grid. A near
  object must fill all five rows of the centre ray and a far one only the middle, with the floor below
  and nothing above a far wall. A grid save must reload and act the same for 300 steps, the v3 fixture
  must load as rays, and a save cannot claim the other retina.

**Results.** The sweep arm is `grid` (`sweep.mjs --arms rehearse30,grid`). Seeds 1-10, re-run on this
code 2026-11-10 (commit c2b5a8d,
[research/results/features-2026-11-10.json](../../research/results/features-2026-11-10.json)); the
numbers match the run on the older line this feature was ported from (f8fb4ab, 2026-10-16). With the
15 rays 9/10 seeds learned every stage (mean 16,515 episodes to graduate; seed 8 did not learn read)
and with the grid 10/10 (12,346); paired over the 9 seeds both graduated the grid needed 3,893 fewer
episodes (p = 0.008), most of it in write (−3,223, p = 0.055). No kept skill was lower (grasp +0.02,
p = 0.051; write +0.06, p = 0.055). The step size
1 / (1 + mean |h|²) moved too (×0.70 on walk to ×1.20 on listen), so the speed-up is confounded with it
(#37); a run at matched step sizes would tell them apart (not done).

Limits:
- One grid shape (5 rows, ±0.35 rad), untuned. The heights are game choices. The page draws its walls
  0.35 tall, lower than the eye, as it always has.
- Read still depends on the fovea, which is unchanged.
- Rendered pixels are still not done: WebGL does not exist in Node, so CI and the save and load check
  would need the ray-cast path anyway.

That a retina samples the image in two dimensions is established. That this ray grid resembles a
retina's sampling is not claimed.

## Learned features: competing hidden units (#65 item 4)

Issue #65 item 4 asked whether sensory features learned by a local competitive Hebbian rule beat the
fixed random expansion: the backprop-free route to learned vision named in #38 and #94. The rule is
Krotov and Hopfield's (2019) competing hidden units.

**How it works.** `GAINS.hebb` is the learning rate. 0, the default, draws nothing and changes nothing
(and `World.develop` returns at once).
- **The rule.** Units that read the same window rank by their input current w·v, over their five
  drive weights w and inputs v. The top one moves toward the input, w += hebb (v − (w·v) w / |w|²),
  and the second moves away with −`hebbDelta` (0.4, their MNIST value) times that. This is their rule
  with p = 2 (they used p = 4). Their weights converge to a sphere; here each unit is put back on the
  sphere of its birth norm after every step. So drive stays at the random weights' scale, and a unit
  that never learns stays exactly as born. A window learns on a step only if its winner's current is
  positive. Like theirs, the rank uses the current, not the unit's final activity (which here also has
  a bias and a sound gain).
- **Which units.** Half the visual units (`hebbShare` 0.5): units reading a retina window, the fovea
  or the fovea memory, picked by a private random stream. The other half keep their random weights,
  so the layer keeps what random sparse wiring is good for (a high dimension for a linear readout:
  Litwin-Kumar et al. 2017). The sound gains and the body units (legs, pen pad) stay random: the gains
  are what pair tones with colours, and the body inputs are a few binary values.
- **Groups.** A unit competes with the others that read the same window: one group per retina window
  (keyed by its top-left ray), one for the fovea, one for its memory. That is 17 groups on 15 rays.
- **When: a critical period.** `World.develop(steps)` runs free play before the curriculum (the sweep
  uses 20,000 steps, about 1.5 s), with reward learning off, in which only the features learn. Then
  they stay fixed. It runs on its own random stream and then replays the first episode, so the
  curriculum draws exactly what it would without it; only the features differ. Fixed features avoid a
  moving target: the actor reads h, and if its units change meaning, every skill's policy changes with
  them. This is Krotov and Hopfield's protocol too (learn the features without labels, freeze them,
  then train a readout). It echoes the critical periods of visual cortex, which are established (Hubel
  and Wiesel 1970); that this period works like those is not claimed. `GAINS.hebbOnline` keeps the
  features learning all through training (not in perform mode), to measure the drift.
- **Saves.** Nothing new: `wIn` was always saved. Which units learn comes from `idx` and a fixed
  stream, and the norms are held, so a loaded brain with `hebbOnline` learns as the saved one would.
- **Sweep arms.** `hebb` (half, critical period), `hebbAll` (every visual unit), `hebbOnline` (half,
  learning throughout) and `grid+hebb`; a row also reports how many learning units moved and their
  mean cosine to birth.
- **Test.** `test_brain.mjs` checks that with `hebb` 0 `develop` changes nothing (the next 2,000
  steps match a fresh world), and with it on that only learning units' drive weights change, each
  keeps its norm, the curriculum's first episode is unchanged, a repeated letter turns a fovea winner
  toward it (cosine above 0.99), an online save reloads and acts the same for 300 steps, and perform
  mode changes no feature.

**Results.** The sweep (seeds 1-10) was re-run on this code 2026-11-10 (commit c2b5a8d,
[research/results/features-2026-11-10.json](../../research/results/features-2026-11-10.json)) and
matches the run on the older line this was ported from (f8fb4ab, 2026-10-16). The pilot and the
colour-unit diagnostic below are from the older line only and were not re-run.
- Pilot (seeds 1-2, feature statistics only): of about 450 learning units in 17 groups only 31-49 ever
  won, about 300 moved as winner or runner-up, and the fovea group's wins went to three units, about one
  per letter. A retina window sees grey walls on most steps, so one unit per window learns "wall" and
  keeps winning, while the runner-ups are pushed off the wall direction and fall silent.
- Sweep, pre-registered with the decision rule "learned features go on by default only if an arm
  graduates at least as many seeds, needs fewer episodes (p < 0.05) and lowers no kept skill by more
  than 0.05": random features graduated 9/10 seeds in 16,515 episodes, `hebb` 9/10 in 22,403 (listen
  +2,886 episodes, p = 0.004, kept listen −0.095, p = 0.023), `hebbAll` 5/10 (the five failures all at
  listen), `hebbOnline` 5/10, grid + `hebb` 7/10 against 10/10 for the grid alone. The rule was not
  met, so `GAINS.hebb` stays 0.
- Why listen: a one-off diagnostic found the retina units driven by a red, green or blue ball fell from
  86-103 to 51-64 after the critical period. The competition silenced colour units, which listen needs.
- The step size moved too (listen ×1.12, grasp ×0.93), so part of some slowdowns may be the step size
  (#37). Matched-step runs were not done.

Limits:
- One rule (p = 2, the top unit Hebbian, the second anti-Hebbian at 0.4), one learning rate, one
  period (20,000 steps). The rule ranks by input current. Krotov and Hopfield's full model ranks final
  activities after lateral inhibition, and they used p = 4 on varied images (MNIST, CIFAR-10). This
  world shows mostly walls, three colours and three letters. A rule that does not push runner-ups off
  the commonest input, or a homeostatic threshold, might keep the colour units. Untested.

That visual cortex tunes its early features to experience in a critical period is established (Hubel
and Wiesel 1970). This run says nothing about whether cortex's rule is like this one. It shows that
this rule, on this world's statistics, removed units the reward-trained readout needed, where a fixed
random sparse expansion, which theory says already suits a linear readout (Litwin-Kumar et al. 2017),
kept them.

## The science behind it

| Mechanism here | Topic file |
|---|---|
| Dopamine as TD error, eligibility traces, three-factor rule | [learning-and-plasticity](../../function/learning-and-plasticity.md) |
| Replay of earlier skills against forgetting | [memory-systems](../../function/memory-systems.md), [sleep-and-memory-consolidation](../../function/sleep-and-memory-consolidation.md) |
| Sound scaling visual drive (gain modulation) | [neural-coding-and-computation](../../function/neural-coding-and-computation.md) |
| Task-context gating, fovea memory as working memory | [attention-and-working-memory](../../function/attention-and-working-memory.md) |
| Actor-critic plus replay as one learner | [build-a-brain-like-learner](../../guides/build-a-brain-like-learner.md) |
| Save brain and Load brain: what the file holds and why | [saving-and-reusing-a-trained-brain](../../simulation/saving-and-reusing-a-trained-brain.md) |
| Grid retina: a richer visual input | [sensory-systems-and-vision](../../function/sensory-systems-and-vision.md) |
| Learned features: competing hidden units in a critical period | [brain-inspired-learning-algorithms](../../learning/brain-inspired-learning-algorithms.md), [efficient-brain-like-learning](../../learning/efficient-brain-like-learning.md) |

## Not done yet

- Real vision from rendered pixels. The retina is ray-cast (15 rays, or a 15 × 5 grid since #94), so it
  runs headless and fast. WebGL does not exist in Node, so a pixel retina would have to keep the ray-cast
  path for CI and for the save and load check.
- Learned sensory features that help. Competing hidden units (#65 item 4) silenced colour units and
  slowed listening; a rule that keeps them is untested (see "Learned features").
- Speech or spoken words instead of pure tones. Multi-letter words. (New letters made of known
  strokes exist as an optional stage, #37; they showed no transfer.)
- Limbs in a physics engine (for example Rapier). The torque and pattern-generator legs (#38) are
  hand-written dynamics, not physics, and the discrete legs stay the default.

## Frozen option evaluation integrity (#112/#154; research-only)

The separate [stateful construction option pilot](stateful_options.mjs) scores
backprop-free policies on an isolated deep copy, including eligibility,
synaptic-importance, hidden, and optional cached state. Evaluation uses its
own RNG, not a temporarily swapped training RNG. [Audit, tests, and remaining
limitations](../../research/stateful-frozen-evaluation-audit-2026-11-12.md).
This is an evaluation integrity change, **not** a demonstrated gain in
compositional transfer or evidence of AGI. Direct `episode(..., {learn:false})`
on a live model is still a stateful performance step; use `scoreTasks`
when isolation is required.

The [exact-decision-budget audit](../../research/stateful-decision-budget-audit-2026-11-12.md)
describes the follow-up M0b repair: every training action, including EXIT,
counts toward the declared primitive-decision budget. A final partial episode
is labelled as truncated rather than a task-level failure. This is an
evaluation integrity change, not an improved learning claim.

[Exact-budget 10-seed result](../../research/stateful-options-exact-negative-2026-11-12.md): all six non-oracle arms scored **0.000 held-out task completion**, despite passing integrity checks; the privileged BFS ceiling reached 1.000. The primary option-transfer hypothesis **failed**. Full raw arm-by-seed records and the statistical gate are archived permanently in Git. Do not claim learned generalization from this pilot.

## References

- McClelland, McNaughton and O'Reilly (1995) "Why there are complementary learning systems in the
  hippocampus and neocortex", *Psychol Rev* 102:419. doi:10.1037/0033-295X.102.3.419
- Munos, Stepleton, Harutyunyan and Bellemare (2016) "Safe and efficient off-policy reinforcement
  learning" (Retrace), NeurIPS. arXiv:1606.02647
- Wilson and McNaughton (1994) "Reactivation of hippocampal ensemble memories during sleep",
  *Science* 265:676. doi:10.1126/science.8036517
- Masse, Grant and Freedman (2018) "Alleviating catastrophic forgetting using context-dependent
  gating and synaptic stabilization", *PNAS* 115:E10467. doi:10.1073/pnas.1803839115
- Carpenter and Grossberg (1987) "A massively parallel architecture for a self-organizing neural
  pattern recognition machine", *Computer Vision, Graphics, and Image Processing* 37:54.
  doi:10.1016/S0734-189X(87)80014-2
- Pardo, Tavakoli, Levdik and Kormushev (2018) "Time limits in reinforcement learning", ICML.
  arXiv:1712.00378
- Zenke, Poole and Ganguli (2017) "Continual learning through synaptic intelligence", ICML.
  arXiv:1703.04200
- Frey and Morris (1997) "Synaptic tagging and long-term potentiation", *Nature* 385:533.
  doi:10.1038/385533a0
- Singh, Jaakkola and Jordan (1994) "Learning without state-estimation in partially observable
  Markovian decision processes", *Proceedings of ICML 1994*, 284-292.
- Krotov and Hopfield (2019) "Unsupervised learning by competing hidden units", *PNAS* 116:7723.
  doi:10.1073/pnas.1820458116
- Litwin-Kumar, Harris, Axel, Sompolinsky and Abbott (2017) "Optimal degrees of synaptic
  connectivity", *Neuron* 93:1153. doi:10.1016/j.neuron.2017.01.030
- Hubel and Wiesel (1970) "The period of susceptibility to the physiological effects of unilateral eye
  closure in kittens", *J Physiol* 206:419. doi:10.1113/jphysiol.1970.sp009022
- Ijspeert (2008) "Central pattern generators for locomotion control in animals and robots: a
  review", *Neural Netw* 21:642. https://pubmed.ncbi.nlm.nih.gov/18555958/

## Fair novelty baseline (10 seeds, 2026-11-12; #111)

The original `novelty.mjs` comparison is **confounded**: random generated
malformed and duplicate strokes and engineered search used uncharged graded
penalties. The follow-up `novelty_fair.mjs` evaluation uses legal random
drawings, retrieval, blind mutation, binary-feedback mutation, and a
**separately priced privileged graded-feedback arm**. Every arm receives
8 validator calls per task on 30 frozen held-out tasks for each of seeds 1–10.

| Arm | Valid drawings/task | Novel valid drawings/task |
|---|---:|---:|
| legal random | 2.287 | 0.583 |
| retrieval | 2.070 | 0.000 |
| blind mutation | 1.963 | 0.523 |
| binary-feedback search | 2.227 | 0.620 |
| privileged graded-feedback search | 2.313 | 0.587 |

**With legal random at 0.583 and binary search at 0.620, no reliable search
advantage is established** (paired delta +0.037 novel drawings/task, 95%
paired bootstrap CI −0.060 to +0.160, exact paired sign-flip p = 0.709).
Graded search at 0.587 is also not distinguishable from legal random in
this 10-seed run (p = 1.000). These are *engineered candidate generators*;
no trained creature is scored. Retrieval scoring zero novelty is expected
because the prior solution library is excluded from novelty.

Reproduce with `node game/world/novelty_fair.mjs 1 2 3 4 5 6 7 8 9 10
--tasks 30 --budget 8 --out /tmp/novelty-fair.json`. The 50 run summaries
are in `research/results/novelty-fair-2026-11-12.json`. The full 1,500
task-arm candidate audit is archived in [the successful GitHub Actions
experiment](https://github.com/faheemkhaskheli9/Brain/actions/runs/43129642597)
(90-day artifact retention). Further details and limitations:
[adversarial evidence report](../../research/novelty-fair-report-2026-11-12.md).
