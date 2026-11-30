// Blueprint v1.3 WP1: reward-starvation diagnostic on the #216 open goal-pair family (#112).
// Dev seeds only. For every curriculum cell (item distance d x goal distance g, goal_curriculum.mjs)
// and training-deadline stretch, a backprop-free Brain variant (fanin step norm, absolute goal
// coding) trains for an exact decision budget on that cell's layouts and is then scored frozen on
// the same layouts at the fixture deadline. A legal random walk on the identical task stream gives
// the exploration baseline. No dev, heldout or sealed layout is used.
import os from "node:os";
import { pathToFileURL } from "node:url";
import { Worker, isMainThread, parentPort, workerData } from "node:worker_threads";
import { rng } from "./brain.js";
import { ALLOWED, initial } from "./stateful_construct.mjs";
import { attempt } from "./matched_step_credit_protocol.mjs";
import { makeLearner, policyFactory, trainEpisode } from "./goal_coding_protocol.mjs";
import { D_LEVELS, G_LEVELS, cellName, curriculumPairs } from "./goal_curriculum.mjs";
import { oneDrop, scoreGoalPairs } from "./stateful_goal_pairs.mjs";
import { resultRecord, writeResult } from "./result.mjs";

// Each variant at its v1.2 WP1 fanin best eta and one grid point either side.
export const VARIANTS = Object.freeze({
  native: Object.freeze({ trace: null, etas: Object.freeze([0.004, 0.008, 0.016]) }),
  "trace-one-step": Object.freeze({ trace: "one-step", etas: Object.freeze([0.008, 0.016, 0.032]) }),
});
export const STRETCHES = Object.freeze([1, 3, 6, 12]);
export const DEV_SEEDS = Object.freeze(Array.from({ length: 10 }, (_, i) => 101 + i));
export const CELLS = Object.freeze(D_LEVELS.flatMap(d => G_LEVELS.map(g => Object.freeze([d, g]))));
const mix = (a, b) => (Math.imul(a >>> 0, 1664525) + b + 1013904223) >>> 0;
const pick = (R, list) => list[Math.floor(R() * list.length)];
export const armLabel = (variant, eta) => variant === "random" ? "random" : `${variant}@${eta}`;

// Same task stream for every arm of a (cell, stretch, seed): episode choice depends only on seed.
function trainStream(seed, tasks, budget, stretch, episode) {
  const R = rng(mix(seed, 307)), stats = { decisions: 0, episodes: 0, deliveries: 0, firstDelivery: null };
  while (stats.decisions < budget) {
    const t = pick(R, tasks), task = { ...t, maxSteps: t.maxSteps * stretch };
    episode(task, Math.min(task.maxSteps, budget - stats.decisions), stats);
    stats.episodes++;
  }
  if (stats.decisions !== budget) throw new Error("decision budget mismatch");
  return stats;
}

function randomEpisode(R) {
  return (task, cap, stats) => {
    let state = initial(task), k = 0;
    while (!state.done && k < cap) {
      const result = oneDrop(task, state, pick(R, ALLOWED));
      k++; stats.decisions++;
      stats.deliveries += Number(result.success);
      if (result.success && stats.firstDelivery === null) stats.firstDelivery = stats.decisions;
      state = result.state;
    }
  };
}

export function row({ variant, eta = null, d, g, stretch, seed }, { budget = 50000, count = 24, repeats = 4 } = {}) {
  const label = armLabel(variant, eta);
  return attempt({ arm: `${label}|${cellName(d, g)}|x${stretch}`, seed, split: "dev-reward-starvation" }, () => {
    const groups = curriculumPairs(seed, d, g, count), tasks = groups.flat();
    let L = null, training;
    if (variant === "random") {
      training = trainStream(seed, tasks, budget, stretch, randomEpisode(rng(mix(seed, 509))));
    } else {
      if (!VARIANTS[variant]?.etas.includes(eta)) throw new Error("unknown variant or eta");
      L = makeLearner("brain-absolute", seed, eta, "fanin");
      L.trace = VARIANTS[variant].trace;
      training = trainStream(seed, tasks, budget, stretch, (task, cap, stats) => trainEpisode(L, task, cap, stats));
    }
    const arm = variant === "random" ? "random" : "brain-absolute";
    const frozen = scoreGoalPairs(groups, policyFactory(arm, L),
      { mode: variant === "random" ? "blind" : "absolute", seed: mix(seed, 401), repeats });
    const deliveryRate = training.deliveries / training.episodes;
    const afterFirst = training.firstDelivery === null ? 0 : (budget - training.firstDelivery) / budget;
    return { variant, eta, d, g, cell: cellName(d, g), stretch, training, deliveryRate,
      afterFirstReward: afterFirst, frozen, primary: frozen, policyOracleQueries: 0 };
  });
}

export function specs({ seeds = DEV_SEEDS, cells = CELLS, stretches = STRETCHES, variants = VARIANTS } = {}) {
  const out = [];
  for (const [d, g] of cells) for (const stretch of stretches) for (const seed of seeds) {
    out.push({ variant: "random", d, g, stretch, seed });
    for (const [variant, v] of Object.entries(variants)) for (const eta of v.etas)
      out.push({ variant, eta, d, g, stretch, seed });
  }
  return out;
}

// Deterministic parallel map: results are returned in spec order regardless of worker timing.
export function runParallel(list, opts, jobs) {
  if (jobs <= 1) return Promise.resolve(list.map(s => row(s, opts)));
  return new Promise((resolve, reject) => {
    const results = new Array(list.length);
    let next = 0, done = 0;
    const url = new URL(import.meta.url);
    for (let w = 0; w < Math.min(jobs, list.length); w++) {
      const worker = new Worker(url, { workerData: { opts } });
      const feed = () => {
        if (next < list.length) { const i = next++; worker.postMessage({ i, spec: list[i] }); }
        else worker.terminate();
      };
      worker.on("message", ({ i, result }) => {
        results[i] = result;
        if (++done === list.length) resolve(results);
        feed();
      });
      worker.on("error", reject);
      feed();
    }
  });
}

if (!isMainThread && workerData?.opts) {
  parentPort.on("message", ({ i, spec }) => parentPort.postMessage({ i, result: row(spec, workerData.opts) }));
} else if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2);
  const option = (name, fallback) => {
    const at = args.indexOf(name);
    return at < 0 ? fallback : args.splice(at, 2)[1];
  };
  const opts = { budget: Number(option("--budget", "50000")), count: Number(option("--count", "24")),
    repeats: Number(option("--repeats", "4")) };
  const seeds = option("--seeds", DEV_SEEDS.join(",")).split(",").map(Number);
  const stretches = option("--stretches", STRETCHES.join(",")).split(",").map(Number);
  const cellArg = option("--cells", null);
  const cells = cellArg ? CELLS.filter(([d, g]) => cellArg.split(",").includes(cellName(d, g))) : CELLS;
  const jobs = Number(option("--jobs", String(Math.max(1, os.cpus().length))));
  const out = option("--out", null);
  if (!out || args.length || seeds.some(s => !(s >= 101)) || !cells.length ||
      stretches.some(s => !STRETCHES.includes(s)) || !(opts.budget >= 1) || !(jobs >= 1))
    throw new Error("usage: --out FILE [--seeds 101,...] [--cells d1-g1,...] [--stretches 1,3] " +
      "[--budget N] [--count N] [--repeats R] [--jobs J]");
  const list = specs({ seeds, cells, stretches });
  const t0 = Date.now();
  const rows = await runParallel(list, opts, jobs);
  writeResult(out, resultRecord({
    experiment: "brain-world/m0c-reward-starvation", baseline: null, runs: rows,
    config: { variants: VARIANTS, stretches, cells: cells.map(([d, g]) => cellName(d, g)), seeds, ...opts,
      stepNorm: "fanin", goalCoding: "absolute", layout: "aligned", dynamics: "one-drop-v1",
      scoring: "frozen, same cell layouts, fixture deadline (x1)" },
    budgets: { trainDecisionsPerRow: opts.budget, policyOracleQueriesPerArm: 0, frozenScoring: true,
      note: "training deadline = stretch x fixture deadline" },
    metrics: { "primary.success": "higher", deliveryRate: "higher" },
  }));
  const errors = rows.filter(r => r.status !== "ok").length;
  console.log(`${rows.length} rows, ${errors} errors, ${((Date.now() - t0) / 1000).toFixed(0)} s`);
}
