// Blueprint v1.2 WP2: goal coding and fair controls on the independent goal-pair families
// (#112, #153). One-drop dynamics, paired counterfactual goals (goal-blind ceiling 0.5).
// Training: open train layouts of one generated suite. Tuning: open dev layouts only. Heldout:
// scattered and barrier layouts, never seen in training or tuning.
// Arms (each sees only goalObservation() of the public observation):
//   brain-absolute / brain-relative / brain-blind  backprop-free Brain, WP1 step norm, aligned layout
//   q-absolute / q-relative                        tabular Q over publicStateKey (relative key is an
//                                                   engineered target-offset abstraction)
//   ac-absolute / ac-relative                      backprop actor-critic MLP (rl.mjs), a comparator
//   random (legal stepwise, blind), heuristic (public maze BFS, reference only, no learning)
// Every learner gets the same number of grid points for its one tuned step parameter.
import { pathToFileURL } from "node:url";
import { rng } from "./brain.js";
import { ALLOWED, initial, observe } from "./stateful_construct.mjs";
import { PublicMazeHeuristic, publicStateKey } from "./stateful_construct_controls.mjs";
import { cloneForEvaluation, createModel, modelBytes } from "./stateful_options.mjs";
import { layout } from "./stateful_credit_protocol.mjs";
import { normLearn, attempt } from "./matched_step_credit_protocol.mjs";
import { ActorCritic } from "./rl.mjs";
import { buildGoalPairSuite, goalObservation, oneDrop, scoreGoalPairs } from "./stateful_goal_pairs.mjs";
import { resultRecord, writeResult } from "./result.mjs";

export const ARMS = Object.freeze(["brain-absolute", "brain-relative", "brain-blind",
  "q-absolute", "q-relative", "ac-absolute", "ac-relative", "random", "heuristic"]);
export const MODE = Object.freeze({ "brain-absolute": "absolute", "brain-relative": "relative",
  "brain-blind": "blind", "q-absolute": "absolute", "q-relative": "absolute",
  "ac-absolute": "absolute", "ac-relative": "relative", random: "blind", heuristic: "absolute" });
// q-relative reads the absolute public observation; its TABLE KEY is the engineered target offset.
export const GRIDS = Object.freeze({
  brain: Object.freeze([0.001, 0.002, 0.004, 0.008, 0.016, 0.032]),
  q: Object.freeze([0.025, 0.05, 0.1, 0.2, 0.4, 0.8]),
  ac: Object.freeze([1e-4, 3e-4, 1e-3, 3e-3, 1e-2, 3e-2]),
});
export const DEV_SEEDS = Object.freeze(Array.from({ length: 10 }, (_, i) => 101 + i));
export const HELDOUT = Object.freeze(["scattered", "barrier"]);
const kind = arm => arm.split("-")[0];
export const isLearner = arm => ["brain", "q", "ac"].includes(kind(arm));
const mix = (a, b) => (Math.imul(a >>> 0, 1664525) + b + 1013904223) >>> 0;
const pick = (R, list) => list[Math.floor(R() * list.length)];
const mean = a => a.length ? a.reduce((s, v) => s + v, 0) / a.length : 0;

// Tabular Q with a tuned step alpha; epsilon 0.2, gamma 0.95 as in PublicTabular.
export class TunedQ {
  constructor(seed, relative, alpha) {
    this.random = rng(seed); this.values = new Map(); this.relative = relative; this.alpha = alpha;
  }
  row(obs) {
    const k = publicStateKey(obs, this.relative);
    if (!this.values.has(k)) this.values.set(k, new Array(ALLOWED.length).fill(0));
    return this.values.get(k);
  }
  act(obs, learn) {
    if (learn && this.random() < 0.2) return pick(this.random, ALLOWED);
    const row = this.row(obs), top = Math.max(...row);
    return pick(this.random, ALLOWED.filter(a => Math.abs(row[a] - top) < 1e-9));
  }
  update(obs, a, r, next, terminal) {
    const q = this.row(obs), future = terminal ? 0 : Math.max(...this.row(next));
    q[a] += this.alpha * (r + 0.95 * future - q[a]);
  }
  clone(seed) {
    const c = new TunedQ(seed, this.relative, this.alpha);
    c.values = new Map([...this.values].map(([k, v]) => [k, [...v]]));
    return c;
  }
}

export function makeLearner(arm, seed, param, stepNorm) {
  if (kind(arm) === "brain") return { arm, param, stepNorm, model: createModel(mix(seed, 211), "flat") };
  if (kind(arm) === "q") return { arm, param, q: new TunedQ(mix(seed, 223), arm === "q-relative", param) };
  if (kind(arm) === "ac") return { arm, param,
    net: new ActorCritic(84, mix(seed, 227), { HID: 64, LR: param, ENT: 0.03, GAMMA: 0.95 }) };
  throw new Error("not a learner: " + arm);
}

const brainInput = obs => layout(obs, "aligned");
// Training episode on a copy of the task whose deadline is `stretch` times the fixture's.
// v1.3: L.trace === "one-step" clears Brain's eligibility traces before every decision (the
// trace-one-step variant); stats.firstDelivery, when initialised to null, records the global
// decision count of the first delivery. Neither changes v1.2 behaviour when absent.
export function trainEpisode(L, task, cap, stats) {
  const mode = MODE[L.arm];
  let state = initial(task), k = 0;
  const steps = [];
  const brain = L.model?.brains[0];
  if (brain) { brain.learning = true; brain.greedy = false; }
  while (!state.done && k < cap) {
    const obs = goalObservation(observe(task, state), mode);
    let action, f;
    if (brain && L.trace === "one-step") { brain.ev.fill(0); brain.eP.fill(0); }
    if (brain) action = brain.act(brain.encode(brainInput(obs), 0), ALLOWED);
    else if (L.q) action = L.q.act(obs, true);
    else ({ k: action, f } = L.net.act(Float64Array.from(obs), ALLOWED, false));
    const result = oneDrop(task, state, action);
    k++; stats.decisions++;
    const nextObs = goalObservation(observe(task, result.state), mode);
    const end = result.done || k === cap;
    if (brain) {
      normLearn(brain, L.param, L.stepNorm, result.reward,
        result.done ? null : brain.encode(brainInput(nextObs), 0), end);
      if (!Number.isFinite(brain.dopamine)) throw new Error("nonfinite TD error");
    } else if (L.q) L.q.update(obs, action, result.reward, nextObs, result.done);
    else steps.push({ x: Float64Array.from(obs), allowed: ALLOWED, k: action, f, r: result.reward });
    stats.deliveries += Number(result.success);
    if (result.success && stats.firstDelivery === null) stats.firstDelivery = stats.decisions;
    state = result.state;
  }
  if (steps.length) {
    L.net.learn(steps);
    if (!L.net.theta.every(Number.isFinite)) throw new Error("nonfinite network");
  }
}

export function train(L, tasks, seed, budget, stretch) {
  const R = rng(mix(seed, 307)), stats = { decisions: 0, episodes: 0, deliveries: 0 };
  while (stats.decisions < budget) {
    const t = pick(R, tasks), task = { ...t, maxSteps: t.maxSteps * stretch };
    trainEpisode(L, task, Math.min(task.maxSteps, budget - stats.decisions), stats);
    stats.episodes++;
  }
  if (stats.decisions !== budget) throw new Error("decision budget mismatch");
  return stats;
}

// Frozen policy factory for scoreGoalPairs: a fresh isolated copy per episode seed.
export function policyFactory(arm, L) {
  if (arm === "random") return s => { const R = rng(s); return { act: () => pick(R, ALLOWED) }; };
  if (arm === "heuristic") return () => new PublicMazeHeuristic();
  if (kind(arm) === "brain") return s => {
    const b = cloneForEvaluation(L.model, s).brains[0];
    b.learning = false; b.greedy = false;
    return { act: obs => b.act(b.encode(brainInput(obs), 0), ALLOWED) };
  };
  if (kind(arm) === "q") return s => { const q = L.q.clone(s); return { act: obs => q.act(obs, false) }; };
  return s => {
    const R = rng(s), net = L.net;
    return { act: obs => {
      const f = net.forward(Float64Array.from(obs), ALLOWED);
      let k = 0, u = R();
      while (k < f.p.length - 1 && (u -= f.p[k]) > 0) k++;
      return ALLOWED[k];
    } };
  };
}

const scoreAll = (arm, L, suite, seed, repeats) => Object.fromEntries(
  ["train", "dev", ...HELDOUT].map(split => [split,
    scoreGoalPairs(suite.splits[split], policyFactory(arm, L), { mode: MODE[arm], seed: mix(seed, 401), repeats })]));

export function row(arm, param, seed, { count = 24, budget = 20000, repeats = 4, stretch = 3,
  stepNorm = "fixed" } = {}) {
  return attempt({ arm: isLearner(arm) ? `${arm}@${param}` : arm, seed, split: "dev-seed-tuning" }, () => {
    const suite = buildGoalPairSuite(seed, count);
    const L = isLearner(arm) ? makeLearner(arm, seed, param, stepNorm) : null;
    const training = L ? train(L, suite.splits.train.flat(), seed, budget, stretch) :
      { decisions: 0, episodes: 0, deliveries: 0 };
    const scores = scoreAll(arm, L, suite, seed, repeats);
    const bytes = L?.model ? modelBytes(L.model) : L?.q ? L.q.values.size * ALLOWED.length * 8 :
      L?.net ? L.net.theta.length * 8 : 0;
    return { baseArm: arm, param, mode: MODE[arm], training, ...scores, primary: scores.dev,
      heldout: mean(HELDOUT.map(s => scores[s].success)), familyHashes: suite.manifest.familyHashes,
      modelBytes: bytes, policyOracleQueries: 0, ...(kind(arm) === "brain" ? { stepNorm } : {}) };
  });
}

// Dev-only selection: highest mean dev success over seeds; error rows score 0; ties -> smaller.
export function select(rows, arm, grid) {
  const curve = grid.map(p => {
    const g = rows.filter(r => r.arm === `${arm}@${p}`);
    return { param: p, dev: mean(g.map(r => r.status === "ok" ? r.scores.dev.success : 0)),
      errors: g.filter(r => r.status !== "ok").length };
  });
  return { curve, selected: curve.reduce((b, s) => s.dev > b.dev + 1e-12 ? s : b).param };
}

export function runProtocol({ seeds = DEV_SEEDS, arms = ARMS, ...opts } = {}) {
  const rows = [], selection = {};
  for (const arm of arms) {
    if (!isLearner(arm)) { for (const s of seeds) rows.push(row(arm, null, s, opts)); continue; }
    const grid = GRIDS[kind(arm)];
    for (const p of grid) for (const s of seeds) rows.push(row(arm, p, s, opts));
    selection[arm] = select(rows, arm, grid);
  }
  return { rows, selection };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2);
  const option = (name, fallback) => {
    const at = args.indexOf(name);
    return at < 0 ? fallback : args.splice(at, 2)[1];
  };
  const opts = { count: Number(option("--count", "24")), budget: Number(option("--budget", "20000")),
    repeats: Number(option("--repeats", "4")), stretch: Number(option("--stretch", "3")),
    stepNorm: option("--step-norm", "fanin") };
  const seeds = option("--seeds", DEV_SEEDS.join(",")).split(",").map(Number);
  const arms = option("--arms", ARMS.join(",")).split(",");
  const out = option("--out", null);
  if (!out || args.length || arms.some(a => !ARMS.includes(a)) || seeds.some(s => s < 101) ||
      !["fixed", "fanin"].includes(opts.stepNorm) || !(opts.budget >= 1) || !(opts.stretch >= 1))
    throw new Error("usage: --out FILE [--seeds 101,...] [--arms a,b] [--budget N] [--count N] " +
      "[--repeats R] [--stretch S] [--step-norm fixed|fanin]");
  const res = runProtocol({ seeds, arms, ...opts });
  writeResult(out, resultRecord({
    experiment: "brain-world/m0c-goal-coding-controls", baseline: "random", runs: res.rows,
    config: { arms, modes: MODE, grids: GRIDS, seeds, ...opts, selection: res.selection,
      layout: "aligned (Brain arms)", dynamics: "one-drop-v1",
      rule: "per learner: max mean dev success over seeds (errors 0, ties -> smaller); heldout " +
        "(scattered, barrier) counted only at the selected value" },
    budgets: { trainDecisionsPerArm: opts.budget, policyOracleQueriesPerArm: 0, frozenScoring: true,
      note: `training deadline ${opts.stretch}x fixture; scoring uses fixture deadlines` },
    metrics: { "primary.success": "higher", heldout: "higher" },
  }));
  for (const arm of arms) {
    const sel = res.selection[arm]?.selected ?? null;
    const g = res.rows.filter(r => r.arm === (isLearner(arm) ? `${arm}@${sel}` : arm) && r.status === "ok");
    console.log(arm.padEnd(15), "sel", String(sel).padEnd(7), "dev", mean(g.map(r => r.scores.dev.success)).toFixed(3),
      "scattered", mean(g.map(r => r.scores.scattered.success)).toFixed(3),
      "barrier", mean(g.map(r => r.scores.barrier.success)).toFixed(3), "ok", g.length);
  }
}
