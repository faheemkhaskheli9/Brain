// v1.3 WP3 driver regressions on UNSEALED seed 99 (sealed seeds 1-20 are never scored here).
import assert from "node:assert/strict";
import { confirmRow, frozenPlan } from "./sealed_confirmation_v13.mjs";
import { curriculumPairs } from "./goal_curriculum.mjs";
import { scheduleHash } from "./curriculum_protocol.mjs";
import { buildSealedSuite } from "./stateful_sealed_families.mjs";
import { buildSealedSuiteV13, sealedSuiteV13 } from "./stateful_sealed_families_v13.mjs";

const schedule = { variant: "native", stretch: 3, stages: [{ cell: "d1-g1", share: 0.5 }, { cell: "dopen-gopen", share: 0.5 }] };
const cfg = { schedule, scheduleSha256: scheduleHash(schedule), budget: 40, count: 3, repeats: 1 };
const wp3 = { candidate: "brain-absolute", candidateParam: 0.008, strongestControl: "q-relative", controlParam: 0.1, runWp3: true };
assert.throws(() => frozenPlan({ gate: { decision: "FAIL" }, wp3: { ...wp3, runWp3: false } }, cfg), /must stay closed/);
assert.throws(() => frozenPlan({ gate: { decision: "PASS" }, wp3 }, { ...cfg, scheduleSha256: "0" }), /hash/);
const plan = frozenPlan({ gate: { decision: "PASS" }, wp3 }, cfg);
assert.deepEqual(Object.keys(plan.arms), ["brain-absolute", "q-relative", "random", "heuristic"]);

const v13 = buildSealedSuiteV13(99, 3);
const manifest = { count: 3, familyHashes: { 99: v13.manifest.familyHashes } };
const suites = { sealed: (s, n) => sealedSuiteV13(s, n, manifest), old: (s, n) => buildSealedSuite(s, n) };
for (const arm of Object.keys(plan.arms)) {
  const r = confirmRow(arm, plan.arms[arm], 99, plan, manifest, suites);
  assert.equal(r.status, "ok", r.reason);
  assert.equal(r.scores.training.decisions, plan.arms[arm] === null ? 0 : 40);
  for (const f of ["comb", "rooms2"]) assert.equal(r.scores[f].episodes, 6);
  for (const f of ["rooms", "maze"]) assert.ok(f in r.scores.regression);
  assert.deepEqual(r.scores.sealedHashes, v13.manifest.familyHashes);
}
const tampered = { count: 3, familyHashes: { 99: { ...v13.manifest.familyHashes, comb: "0".repeat(64) } } };
assert.equal(confirmRow("random", null, 99, plan, tampered,
  { ...suites, sealed: (s, n) => sealedSuiteV13(s, n, tampered) }).status, "error", "tampered hash refused");
assert.equal(confirmRow("random", null, 101, plan, manifest, suites).status, "error", "dev seed refused");
// WP4 mutation: a sealed family that contains a curriculum layout must fail closed.
const leaky = (s, n) => {
  const real = sealedSuiteV13(s, n, manifest);
  return { ...real, splits: { ...real.splits, comb: [curriculumPairs(99, 1, 1, 3)[0], ...real.splits.comb.slice(1)] } };
};
const leak = confirmRow("random", null, 99, plan, manifest, { ...suites, sealed: leaky });
assert.equal(leak.status, "error");
assert.match(leak.reason, /leaks/);
console.log("v1.3 sealed confirmation tests passed");
