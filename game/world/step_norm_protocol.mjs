// Blueprint v1.2 WP1: width-independent step normaliser, dev-only step windows (#112, #65).
// Each arm (native, trace-one-step, no-hidden) learns with Brain's own GAINS.stepNorm in
// "fixed" (per-weight step = eta) and "fanin" (eta / (1 + mean h^2 over active features)) modes,
// on the one-drop family's development goals and development seeds only. No evaluation seed or
// heldout goal is touched. For each arm and mode it reports the dev-success curve, divergence per
// eta and the usable window: contiguous grid points around the best eta with zero diverged seeds
// and mean dev success >= half the best. Output feeds WP2, which re-tunes eta on its own family.
import { pathToFileURL } from "node:url";
import { resultRecord, writeResult } from "./result.mjs";
import { GOALS, assertGoalSplits, makeModel } from "./stateful_credit_protocol.mjs";
import { STEP_NORMS, attempt, score, train } from "./matched_step_credit_protocol.mjs";

export const ARMS = Object.freeze(["native", "trace-one-step", "no-hidden"]);
export const ETAS = Object.freeze([0.001, 0.002, 0.004, 0.008, 0.016, 0.032, 0.064, 0.128,
  0.256, 0.512]);
export const DEV_SEEDS = Object.freeze(Array.from({ length: 10 }, (_, i) => 101 + i));
export const MODES = STEP_NORMS;
const mean = a => a.length ? a.reduce((s, v) => s + v, 0) / a.length : 0;
export const label = (mode, arm, eta) => `${mode}:${arm}@eta${eta}`;

export function devRow(mode, arm, eta, seed, { budget = 8000, repeats = 12 } = {}) {
  return attempt({ arm: label(mode, arm, eta), seed, split: "dev-step-window" }, () => {
    const model = makeModel(seed, arm);
    const training = train(model, arm, "dev", seed, budget, eta, GOALS, mode);
    const dev = score(model, arm, "dev", repeats, seed);
    return { mode, baseArm: arm, eta, training, dev, primary: dev };
  });
}

// Curve, best eta (ties -> smaller), usable window. Diverged (error) rows score 0.
export function summarize(rows, mode, arm, etas = ETAS) {
  const curve = etas.map(eta => {
    const g = rows.filter(r => r.arm === label(mode, arm, eta));
    return { eta, devSuccess: mean(g.map(r => r.status === "ok" ? r.scores.dev.success : 0)),
      diverged: g.filter(r => r.status !== "ok").length, seeds: g.length };
  });
  const best = curve.reduce((b, s) => s.devSuccess > b.devSuccess + 1e-12 ? s : b);
  const at = curve.indexOf(best);
  const usable = s => s.diverged === 0 && s.devSuccess >= best.devSuccess / 2 && s.devSuccess > 0;
  let lo = at, hi = at;
  if (usable(best)) {
    while (lo > 0 && usable(curve[lo - 1])) lo--;
    while (hi < curve.length - 1 && usable(curve[hi + 1])) hi++;
  }
  const width = usable(best) ? hi - lo + 1 : 0;
  return { mode, arm, curve, bestEta: best.eta, bestDev: best.devSuccess, window: width ?
    [curve[lo].eta, curve[hi].eta] : null, windowWidth: width,
    divergenceRate: mean(curve.map(s => s.diverged / Math.max(1, s.seeds))),
    atGridEdge: at === curve.length - 1 };
}

// Preregistered choice per arm: the mode with the wider window, then higher best dev, then
// "fixed" (listed first). Exit passes for an arm when its chosen window has >= 2 grid points.
export function choose(summaries) {
  return Object.fromEntries(ARMS.map(arm => {
    const s = MODES.map(m => summaries.find(x => x.arm === arm && x.mode === m));
    const pick = s.reduce((b, x) => x.windowWidth > b.windowWidth ||
      (x.windowWidth === b.windowWidth && x.bestDev > b.bestDev + 1e-12) ? x : b);
    return [arm, { mode: pick.mode, eta: pick.bestEta, window: pick.window,
      windowWidth: pick.windowWidth, exit: pick.windowWidth >= 2 ? "PASS" : "NEGATIVE" }];
  }));
}

export function runProtocol({ seeds = DEV_SEEDS, etas = ETAS, budget = 8000, repeats = 12 } = {}) {
  const rows = [];
  for (const mode of MODES) for (const arm of ARMS) for (const eta of etas) for (const seed of seeds)
    rows.push(devRow(mode, arm, eta, seed, { budget, repeats }));
  const summaries = MODES.flatMap(m => ARMS.map(a => summarize(rows, m, a, etas)));
  return { rows, summaries, chosen: choose(summaries) };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2);
  const option = (name, fallback) => {
    const at = args.indexOf(name);
    return at < 0 ? fallback : args.splice(at, 2)[1];
  };
  const budget = Number(option("--budget", "8000")), repeats = Number(option("--repeats", "12"));
  const seeds = option("--dev-seeds", DEV_SEEDS.join(",")).split(",").map(Number);
  const etas = option("--etas", ETAS.join(",")).split(",").map(Number);
  const out = option("--out", null);
  if (!out || args.length || !Number.isSafeInteger(budget) || budget < 1 || repeats < 1 ||
      seeds.some(s => !Number.isSafeInteger(s) || s < 101) || new Set(seeds).size !== seeds.length ||
      etas.length < 2 || etas.some(e => !(e > 0)) || new Set(etas).size !== etas.length)
    throw new Error("usage: --out FILE [--budget N] [--repeats R] [--dev-seeds a,b] [--etas a,b]");
  assertGoalSplits();
  const res = runProtocol({ seeds, etas, budget, repeats });
  writeResult(out, resultRecord({
    experiment: "brain-world/m0c-step-norm-windows",
    baseline: label("fixed", "native", res.chosen.native.eta), runs: res.rows,
    config: { arms: ARMS, modes: MODES, goals: { dev: GOALS.dev }, devSeeds: seeds, etaGrid: etas,
      budget, repeats, family: "one-drop", summaries: res.summaries, chosen: res.chosen,
      rule: "usable = 0 diverged seeds and dev >= best/2 and > 0, contiguous around the best " +
        "eta (ties -> smaller); per arm the mode with the wider window, then higher best dev, " +
        "then fixed; exit PASS if window >= 2 grid points" },
    budgets: { trainDecisionsPerArm: budget, policyOracleQueriesPerArm: 0, frozenScoring: true,
      note: "development goals and seeds only; no evaluation seed or heldout goal touched" },
    metrics: { "primary.success": "higher" },
  }));
  for (const s of res.summaries)
    console.log(`${s.mode}:${s.arm}`.padEnd(22), "best", s.bestEta, s.bestDev.toFixed(3),
      "window", JSON.stringify(s.window), "width", s.windowWidth,
      "div", s.divergenceRate.toFixed(2));
  console.log("chosen", JSON.stringify(res.chosen));
}
