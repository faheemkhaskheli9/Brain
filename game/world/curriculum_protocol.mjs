// Blueprint v1.3 WP2: equal fixed-schedule curriculum, learnability gate and transfer on the
// #216 families (#112, #153). The schedule (stages, decision shares, training stretch) and the
// Brain variant come from the frozen WP1 analysis; every arm receives the identical schedule.
// Stages draw layouts from goal_curriculum.mjs (train-half open layouts; the final stage is the
// #216 train split). Scoring is frozen: train, dev, scattered and barrier at the fixture deadline,
// plus dev and heldout at x3 the fixture deadline (H06). Arms and tuning grids are v1.2 WP2's.
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import os from "node:os";
import { pathToFileURL } from "node:url";
import { Worker, isMainThread, parentPort, workerData } from "node:worker_threads";
import { rng } from "./brain.js";
import { attempt } from "./matched_step_credit_protocol.mjs";
import { ARMS, GRIDS, HELDOUT, MODE, isLearner, makeLearner, policyFactory, trainEpisode } from
  "./goal_coding_protocol.mjs";
import { assertNoLeak, curriculumPairs } from "./goal_curriculum.mjs";
import { buildGoalPairSuite, scoreGoalPairs } from "./stateful_goal_pairs.mjs";
import { ALLOWED } from "./stateful_construct.mjs";
import { modelBytes } from "./stateful_options.mjs";
import { resultRecord, writeResult } from "./result.mjs";

export const DEV_SEEDS = Object.freeze(Array.from({ length: 10 }, (_, i) => 101 + i));
const TRACE = { native: null, "trace-one-step": "one-step" };
const kind = arm => arm.split("-")[0];
const mix = (a, b) => (Math.imul(a >>> 0, 1664525) + b + 1013904223) >>> 0;
const pick = (R, list) => list[Math.floor(R() * list.length)];
const mean = a => a.length ? a.reduce((s, v) => s + v, 0) / a.length : 0;
const parseCell = c => c.slice(1).split("-g").map(v => v === "open" ? "open" : Number(v));

// From the WP1 analysis: { variant, stretch, stages: [{cell, share}] }.
export function scheduleFrom(wp1) {
  if (wp1.exit !== "PASS" || !wp1.schedule) throw new Error("WP1 did not pass; WP2 must not run");
  const { variant, stretch, stages } = wp1.schedule;
  if (!(variant in TRACE) || !(stretch >= 1) || !stages.length ||
      stages[stages.length - 1].cell !== "dopen-gopen" ||
      Math.abs(stages.reduce((s, x) => s + x.share, 0) - 1) > 1e-9) throw new Error("invalid schedule");
  return { variant, stretch, stages: stages.map(s => ({ cell: s.cell, share: s.share })) };
}
export const scheduleHash = schedule => createHash("sha256").update(JSON.stringify(schedule)).digest("hex");

// Exact per-stage decision counts: floor(share * budget), the last stage takes the remainder.
export function stageBudgets(schedule, budget) {
  const n = schedule.stages.map(s => Math.floor(s.share * budget));
  n[n.length - 1] = budget - n.slice(0, -1).reduce((a, b) => a + b, 0);
  return n;
}

export function trainCurriculum(L, seed, schedule, budget, count, suite) {
  const R = rng(mix(seed, 307));
  const stages = schedule.stages.map(s => s.cell === "dopen-gopen" ? suite.splits.train :
    curriculumPairs(seed, ...parseCell(s.cell), count));
  assertNoLeak(stages, [suite]);
  const budgets = stageBudgets(schedule, budget), perStage = [];
  const total = { decisions: 0, episodes: 0, deliveries: 0, firstDelivery: null };
  stages.forEach((groups, i) => {
    const tasks = groups.flat(), stats = { decisions: 0, episodes: 0, deliveries: 0, firstDelivery: null };
    while (stats.decisions < budgets[i]) {
      const t = pick(R, tasks), task = { ...t, maxSteps: t.maxSteps * schedule.stretch };
      const before = stats.decisions;
      if (L) trainEpisode(L, task, Math.min(task.maxSteps, budgets[i] - stats.decisions), stats);
      stats.episodes++;
      if (stats.decisions === before) throw new Error("episode made no decision");
    }
    if (stats.decisions !== budgets[i]) throw new Error("stage budget mismatch");
    perStage.push({ cell: schedule.stages[i].cell, ...stats });
    total.decisions += stats.decisions; total.episodes += stats.episodes; total.deliveries += stats.deliveries;
    if (total.firstDelivery === null && stats.firstDelivery !== null)
      total.firstDelivery = total.decisions - stats.decisions + stats.firstDelivery;
  });
  return { ...total, stages: perStage };
}

const stretchGroups = (groups, k) => groups.map(pair => pair.map(t => ({ ...t, maxSteps: t.maxSteps * k })));

export function row(arm, param, seed, schedule, { count = 24, budget = 100000, repeats = 4 } = {}) {
  return attempt({ arm: isLearner(arm) ? `${arm}@${param}` : arm, seed, split: "dev-curriculum" }, () => {
    const suite = buildGoalPairSuite(seed, count);
    const L = isLearner(arm) ? makeLearner(arm, seed, param, "fanin") : null;
    if (L && kind(arm) === "brain") L.trace = TRACE[schedule.variant];
    const training = L ? trainCurriculum(L, seed, schedule, budget, count, suite) :
      { decisions: 0, episodes: 0, deliveries: 0, firstDelivery: null, stages: [] };
    const score = (groups, salt) => scoreGoalPairs(groups, policyFactory(arm, L),
      { mode: MODE[arm], seed: mix(seed, salt), repeats });
    const s = Object.fromEntries(["train", "dev", ...HELDOUT].map(sp => [sp, score(suite.splits[sp], 401)]));
    const x3 = Object.fromEntries(["dev", ...HELDOUT].map(sp => [sp, score(stretchGroups(suite.splits[sp], 3), 401)]));
    const bytes = L?.model ? modelBytes(L.model) : L?.q ? L.q.values.size * ALLOWED.length * 8 :
      L?.net ? L.net.theta.length * 8 : 0;
    return { baseArm: arm, param, mode: MODE[arm], training, ...s, x3, primary: s.dev,
      heldout: mean(HELDOUT.map(sp => s[sp].success)), familyHashes: suite.manifest.familyHashes,
      modelBytes: bytes, policyOracleQueries: 0,
      ...(kind(arm) === "brain" ? { stepNorm: "fanin", variant: schedule.variant } : {}) };
  });
}

export function specs({ seeds = DEV_SEEDS, arms = ARMS } = {}) {
  const out = [];
  for (const arm of arms) {
    if (!isLearner(arm)) { for (const seed of seeds) out.push({ arm, param: null, seed }); continue; }
    for (const param of GRIDS[kind(arm)]) for (const seed of seeds) out.push({ arm, param, seed });
  }
  return out;
}

export function runParallel(list, schedule, opts, jobs) {
  if (jobs <= 1) return Promise.resolve(list.map(s => row(s.arm, s.param, s.seed, schedule, opts)));
  return new Promise((resolve, reject) => {
    const results = new Array(list.length);
    let next = 0, done = 0;
    for (let w = 0; w < Math.min(jobs, list.length); w++) {
      const worker = new Worker(new URL(import.meta.url), { workerData: { schedule, opts } });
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

// Dev-only selection as v1.2: highest mean dev success, errors 0, ties -> smaller value.
export function select(rows, arm, grid) {
  const curve = grid.map(p => {
    const g = rows.filter(r => r.arm === `${arm}@${p}`);
    return { param: p, dev: mean(g.map(r => r.status === "ok" ? r.scores.dev.success : 0)) };
  });
  return { curve, selected: curve.reduce((b, s) => s.dev > b.dev + 1e-12 ? s : b).param };
}

if (!isMainThread && workerData?.schedule) {
  parentPort.on("message", ({ i, spec }) =>
    parentPort.postMessage({ i, result: row(spec.arm, spec.param, spec.seed, workerData.schedule, workerData.opts) }));
} else if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2);
  const option = (name, fallback) => {
    const at = args.indexOf(name);
    return at < 0 ? fallback : args.splice(at, 2)[1];
  };
  const wp1 = option("--wp1-analysis", null), out = option("--out", null);
  const opts = { count: Number(option("--count", "24")), budget: Number(option("--budget", "100000")),
    repeats: Number(option("--repeats", "4")) };
  const seeds = option("--seeds", DEV_SEEDS.join(",")).split(",").map(Number);
  const arms = option("--arms", ARMS.join(",")).split(",");
  const jobs = Number(option("--jobs", String(Math.max(1, os.cpus().length))));
  if (!wp1 || !out || args.length || arms.some(a => !ARMS.includes(a)) || seeds.some(s => !(s >= 101)) ||
      !(opts.budget >= 1) || !(jobs >= 1))
    throw new Error("usage: --wp1-analysis A.json --out FILE [--seeds 101,..] [--arms a,b] [--budget N] " +
      "[--count N] [--repeats R] [--jobs J]");
  const schedule = scheduleFrom(JSON.parse(readFileSync(wp1, "utf8")));
  const t0 = Date.now();
  const rows = await runParallel(specs({ seeds, arms }), schedule, opts, jobs);
  const selection = Object.fromEntries(arms.filter(isLearner).map(a => [a, select(rows, a, GRIDS[kind(a)])]));
  writeResult(out, resultRecord({
    experiment: "brain-world/m0c-curriculum-gate", baseline: "random", runs: rows,
    config: { arms, modes: MODE, grids: GRIDS, seeds, ...opts, schedule, scheduleSha256: scheduleHash(schedule),
      selection, stepNorm: "fanin", layout: "aligned (Brain arms)", dynamics: "one-drop-v1",
      rule: "per learner: max mean dev success (errors 0, ties -> smaller); gate and outcomes in " +
        "research/m0c-curriculum-gate-protocol-2026-11-30.md" },
    budgets: { trainDecisionsPerArm: opts.budget, policyOracleQueriesPerArm: 0, frozenScoring: true,
      note: `curriculum decisions included; training deadline ${schedule.stretch}x fixture` },
    metrics: { "primary.success": "higher", heldout: "higher" },
  }));
  console.log(`${rows.length} rows, ${rows.filter(r => r.status !== "ok").length} errors, ` +
    `${((Date.now() - t0) / 1000).toFixed(0)} s`);
  for (const arm of arms) {
    const sel = selection[arm]?.selected ?? null;
    const g = rows.filter(r => r.arm === (isLearner(arm) ? `${arm}@${sel}` : arm) && r.status === "ok");
    console.log(arm.padEnd(15), "sel", String(sel).padEnd(7), "train", mean(g.map(r => r.scores.train.success)).toFixed(3),
      "dev", mean(g.map(r => r.scores.dev.success)).toFixed(3),
      "scattered", mean(g.map(r => r.scores.scattered.success)).toFixed(3),
      "barrier", mean(g.map(r => r.scores.barrier.success)).toFixed(3));
  }
}
