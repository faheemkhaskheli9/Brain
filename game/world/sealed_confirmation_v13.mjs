// Blueprint v1.3 WP3: fresh sealed confirmation (#112, #154). Runs only when the frozen v1.3 WP2
// analysis records a gate PASS. Candidate, control, their tuned values, the curriculum schedule,
// budget, count and repeats are read from WP2; nothing is re-tuned. Seeds 1-20 train on their own
// curriculum + #216 open train layouts and are scored frozen on the v1.3 sealed families (comb,
// rooms2; hashes in m0c-sealed-families-v13-manifest-2026-11-30.json) and, as a regression
// reference only, on the opened v1.2 rooms and maze families.
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { buildGoalPairSuite, scoreGoalPairs } from "./stateful_goal_pairs.mjs";
import { FAMILIES, SEALED_SEEDS, sealedSuiteV13 } from "./stateful_sealed_families_v13.mjs";
import { FAMILIES as OLD, sealedSuite } from "./stateful_sealed_families.mjs";
import { MODE, isLearner, makeLearner, policyFactory } from "./goal_coding_protocol.mjs";
import { scheduleHash, trainCurriculum } from "./curriculum_protocol.mjs";
import { assertNoLeak, curriculumPairs } from "./goal_curriculum.mjs";
import { attempt } from "./matched_step_credit_protocol.mjs";
import { resultRecord, writeResult } from "./result.mjs";

const mix = (a, b) => (Math.imul(a >>> 0, 1664525) + b + 1013904223) >>> 0;
const mean = a => a.length ? a.reduce((s, v) => s + v, 0) / a.length : 0;
const TRACE = { native: null, "trace-one-step": "one-step" };
const parseCell = c => c.slice(1).split("-g").map(v => v === "open" ? "open" : Number(v));

// WP4: no curriculum stage may contain a sealed (v1.3) or opened v1.2 evaluation layout.
export function assertCurriculumSealedFree(seed, plan, suites) {
  const stages = plan.schedule.stages.filter(s => s.cell !== "dopen-gopen")
    .map(s => curriculumPairs(seed, ...parseCell(s.cell), plan.count));
  return assertNoLeak(stages, suites);
}

export function frozenPlan(wp2Analysis, wp2Config) {
  if (wp2Analysis.gate?.decision !== "PASS" || !wp2Analysis.wp3?.runWp3)
    throw new Error("WP2 gate did not pass; sealed families must stay closed");
  if (scheduleHash(wp2Config.schedule) !== wp2Config.scheduleSha256) throw new Error("schedule hash mismatch");
  const { candidate, candidateParam, strongestControl, controlParam } = wp2Analysis.wp3;
  return { arms: { [candidate]: candidateParam, [strongestControl]: controlParam, random: null, heuristic: null },
    candidate, control: strongestControl, gate: wp2Analysis.gate.decision, schedule: wp2Config.schedule,
    budget: wp2Config.budget, count: wp2Config.count, repeats: wp2Config.repeats, stepNorm: "fanin" };
}

// suites: injectable for tests on unsealed seeds; defaults verify the committed manifests.
export function confirmRow(arm, param, seed, plan, manifest, suites = {
  sealed: (s, n) => sealedSuiteV13(s, n, manifest), old: (s, n) => sealedSuite(s, n) }) {
  return attempt({ arm, seed, split: "sealed-confirmation-v13" }, () => {
    if (seed > 100) throw new Error("confirmation seeds are 1-20");
    const sealed = suites.sealed(seed, plan.count), old = suites.old(seed, plan.count);
    const open = buildGoalPairSuite(seed, plan.count);
    assertCurriculumSealedFree(seed, plan, [sealed, old]);
    const L = isLearner(arm) ? makeLearner(arm, seed, param, plan.stepNorm) : null;
    if (L && arm.startsWith("brain")) L.trace = TRACE[plan.schedule.variant];
    const training = L ? trainCurriculum(L, seed, plan.schedule, plan.budget, plan.count, open) :
      { decisions: 0, episodes: 0, deliveries: 0, stages: [] };
    const score = groups => scoreGoalPairs(groups, policyFactory(arm, L),
      { mode: MODE[arm], seed: mix(seed, 409), repeats: plan.repeats });
    const fam = Object.fromEntries(FAMILIES.map(f => [f, score(sealed.splits[f])]));
    const regression = Object.fromEntries(OLD.map(f => [f, score(old.splits[f])]));
    return { baseArm: arm, param, training, train: score(open.splits.train), ...fam, regression,
      heldout: mean(FAMILIES.map(f => fam[f].success)), primary: { success: mean(FAMILIES.map(f => fam[f].success)) },
      sealedHashes: sealed.manifest.familyHashes, policyOracleQueries: 0 };
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2);
  const option = (name, fallback) => {
    const at = args.indexOf(name);
    return at < 0 ? fallback : args.splice(at, 2)[1];
  };
  const wp2 = option("--wp2-analysis", null), wp2raw = option("--wp2-result", null);
  const out = option("--out", null), budget = option("--budget", null);
  const seeds = option("--seeds", SEALED_SEEDS.join(",")).split(",").map(Number);
  if (!wp2 || !wp2raw || !out || args.length) throw new Error(
    "usage: --wp2-analysis A.json --wp2-result R.json --out FILE [--seeds 1,..] [--budget N (smoke only)]");
  const plan = frozenPlan(JSON.parse(readFileSync(wp2, "utf8")), JSON.parse(readFileSync(wp2raw, "utf8")).config);
  if (budget) plan.budget = Number(budget);
  const manifest = JSON.parse(readFileSync(new URL("../../research/results/m0c-sealed-families-v13-manifest-2026-11-30.json",
    import.meta.url), "utf8"));
  const runs = [];
  for (const [arm, param] of Object.entries(plan.arms)) for (const seed of seeds)
    runs.push(confirmRow(arm, param, seed, plan, manifest));
  writeResult(out, resultRecord({
    experiment: "brain-world/m0c-sealed-confirmation-v13", baseline: plan.control, runs,
    config: { ...plan, seeds, families: FAMILIES, regressionFamilies: OLD, smoke: Boolean(budget),
      manifest: "research/results/m0c-sealed-families-v13-manifest-2026-11-30.json" },
    budgets: { trainDecisionsPerArm: plan.budget, policyOracleQueriesPerArm: 0, frozenScoring: true,
      note: "frozen v1.3 WP2 configuration and curriculum; no tuning on sealed families" },
    metrics: { "primary.success": "higher" },
  }));
  for (const arm of Object.keys(plan.arms)) {
    const g = runs.filter(r => r.arm === arm && r.status === "ok");
    console.log(arm.padEnd(15), FAMILIES.map(f => f + " " + mean(g.map(r => r.scores[f].success)).toFixed(3)).join(" "),
      "ok", g.length, "/", seeds.length);
  }
}
