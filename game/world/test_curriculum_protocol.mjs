// Blueprint v1.3 WP2 regressions: schedule parsing, exact stage budgets, identical schedule for
// every arm, Brain variant flag, x3 scoring, determinism and parallel == serial.
import assert from "node:assert/strict";
import { row, runParallel, scheduleFrom, scheduleHash, specs, stageBudgets, trainCurriculum } from
  "./curriculum_protocol.mjs";
import { makeLearner } from "./goal_coding_protocol.mjs";
import { buildGoalPairSuite } from "./stateful_goal_pairs.mjs";

const wp1 = { exit: "PASS", schedule: { variant: "trace-one-step", eta: 0.032, stretch: 3,
  stages: [{ cell: "d1-g1", share: 0.25 }, { cell: "d2-g1", share: 0.25 }, { cell: "dopen-gopen", share: 0.5 }] } };
const schedule = scheduleFrom(wp1);
assert.throws(() => scheduleFrom({ exit: "NEGATIVE", schedule: null }), /must not run/);
assert.throws(() => scheduleFrom({ exit: "PASS", schedule: { ...wp1.schedule, stages: wp1.schedule.stages.slice(0, 2) } }),
  /invalid schedule/);
assert.match(scheduleHash(schedule), /^[0-9a-f]{64}$/);
assert.deepEqual(stageBudgets(schedule, 101), [25, 25, 51]);
assert.deepEqual(stageBudgets(schedule, 100000), [25000, 25000, 50000]);

// The curriculum stream is the same for a learner and for the no-learning pass.
const suite = buildGoalPairSuite(101, 4);
const L = makeLearner("q-absolute", 101, 0.1, "fanin");
const t = trainCurriculum(L, 101, schedule, 203, 4, suite);
assert.equal(t.decisions, 203);
assert.deepEqual(t.stages.map(s => [s.cell, s.decisions]), [["d1-g1", 50], ["d2-g1", 50], ["dopen-gopen", 103]]);

const opts = { budget: 203, count: 4, repeats: 1 };
const rows = ["brain-absolute", "brain-blind", "q-relative", "ac-absolute"].map(a =>
  row(a, a.startsWith("brain") ? 0.008 : a.startsWith("q") ? 0.1 : 0.001, 101, schedule, opts));
for (const r of rows) {
  assert.equal(r.status, "ok", r.reason);
  assert.deepEqual(r.scores.training.stages.map(s => [s.cell, s.decisions]),
    [["d1-g1", 50], ["d2-g1", 50], ["dopen-gopen", 103]], "identical schedule for every arm");
  for (const sp of ["dev", "scattered", "barrier"]) assert.ok(sp in r.scores.x3);
  assert.equal(r.scores.policyOracleQueries, 0);
}
assert.equal(rows[0].scores.variant, "trace-one-step");
assert.ok(rows[1].scores.dev.maxGoalsPerRepeat <= 1, "blind arm stays blind");
assert.deepEqual(row("brain-absolute", 0.008, 101, schedule, opts).scores, rows[0].scores, "deterministic");
const nat = row("brain-absolute", 0.016, 101, { ...schedule, variant: "native" }, { ...opts, budget: 3000 });
const one = row("brain-absolute", 0.016, 101, schedule, { ...opts, budget: 3000 });
assert.notDeepEqual(nat.scores.training, one.scores.training, "variant flag is live");

const list = specs({ seeds: [101], arms: ["brain-relative", "random", "heuristic"] });
assert.equal(list.length, 8);
const strip = r => ({ ...r, seconds: null });
assert.deepEqual((await runParallel(list, schedule, opts, 3)).map(strip),
  (await runParallel(list, schedule, opts, 1)).map(strip));
console.log("curriculum protocol tests passed");
