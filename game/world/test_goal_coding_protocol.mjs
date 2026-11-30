// WP2 goal-coding protocol: exact budgets, frozen scoring, ceilings, selection rule, TunedQ.
import assert from "node:assert/strict";
import { modelDigest } from "./stateful_options.mjs";
import { buildGoalPairSuite, scoreGoalPairs } from "./stateful_goal_pairs.mjs";
import { observe, initial } from "./stateful_construct.mjs";
import { ARMS, DEV_SEEDS, GRIDS, MODE, TunedQ, isLearner, makeLearner, policyFactory, row,
  runProtocol, select, train } from "./goal_coding_protocol.mjs";

assert.ok(DEV_SEEDS.every(s => s > 100), "tuning seeds disjoint from confirmation seeds");
assert.ok(Object.values(GRIDS).every(g => g.length === 6), "equal search budget per learner");
assert.equal(MODE["q-relative"], "absolute", "relative Q keys the absolute observation");
assert.equal(MODE["brain-blind"], "blind");
assert.equal(MODE.random, "blind");

// TunedQ: one update is alpha * (r + 0.95 * max next - q).
{
  const suite = buildGoalPairSuite(101, 1), task = suite.splits.train[0][0];
  const obs = observe(task, initial(task)), q = new TunedQ(1, false, 0.5);
  q.row(obs)[2] = 1;
  q.update(obs, 2, 0.4, obs, false);
  assert.ok(Math.abs(q.row(obs)[2] - (1 + 0.5 * (0.4 + 0.95 * 1 - 1))) < 1e-12);
  const c = q.clone(9);
  c.row(obs)[0] = 7;
  assert.notEqual(q.row(obs)[0], 7, "clone does not alias");
}

// Training spends exactly the budget; frozen scoring never changes the learner.
const suite = buildGoalPairSuite(102, 2);
for (const arm of ARMS.filter(isLearner)) {
  const L = makeLearner(arm, 102, GRIDS[arm.split("-")[0]][2], "fixed");
  const t = train(L, suite.splits.train.flat(), 102, 150, 3);
  assert.equal(t.decisions, 150, arm);
  const before = L.model ? modelDigest(L.model) : L.q ? JSON.stringify([...L.q.values]) :
    Buffer.from(L.net.theta.buffer).toString("base64");
  scoreGoalPairs(suite.splits.dev, policyFactory(arm, L), { mode: MODE[arm], seed: 5, repeats: 2 });
  const after = L.model ? modelDigest(L.model) : L.q ? JSON.stringify([...L.q.values]) :
    Buffer.from(L.net.theta.buffer).toString("base64");
  assert.equal(after, before, arm + " frozen scoring changed the learner");
}

// Rows: every arm runs, blind arms respect the paired ceiling (scoreGoalPairs throws otherwise).
const res = runProtocol({ seeds: [103], arms: ARMS, budget: 120, count: 2, repeats: 1, stretch: 3 });
const learners = ARMS.filter(isLearner).length;
assert.equal(res.rows.length, learners * 6 + (ARMS.length - learners));
for (const r of res.rows) {
  assert.equal(r.status, "ok", r.arm + " " + r.reason);
  assert.equal(r.scores.policyOracleQueries, 0);
  assert.equal(r.scores.training.decisions, isLearner(r.scores.baseArm) ? 120 : 0);
  for (const s of ["scattered", "barrier"]) assert.ok(r.scores[s].episodes > 0);
  if (MODE[r.scores.baseArm] === "blind")
    for (const s of ["dev", "scattered", "barrier"]) assert.ok(r.scores[s].maxGoalsPerRepeat <= 1);
}
assert.equal(res.rows.find(r => r.arm === "heuristic").scores.train.success, 1);

// Selection: dev only, errors score 0, ties -> smaller.
const fake = [{ arm: "x@1", status: "ok", scores: { dev: { success: 0.4 } } },
  { arm: "x@2", status: "ok", scores: { dev: { success: 0.4 } } },
  { arm: "x@3", status: "error", scores: {} }];
assert.equal(select(fake, "x", [1, 2, 3]).selected, 1);
assert.equal(select([...fake, { arm: "x@2", status: "ok", scores: { dev: { success: 0.9 } } }], "x", [1, 2, 3]).selected, 2);
assert.equal(row("nope", 1, 101, { count: 1 }).status, "error", "unknown arm is a recorded error row");
console.log("goal-coding protocol tests passed");
