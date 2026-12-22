// Blueprint v1.3 WP1 regressions: curriculum cells, task-stream parity, exact budgets,
// leak-freedom and deterministic parallel execution.
import assert from "node:assert/strict";
import { SIDE } from "./stateful_construct.mjs";
import { D_LEVELS, G_LEVELS, assertNoLeak, curriculumPairs, isTrainKey } from "./goal_curriculum.mjs";
import { buildGoalPairSuite, layoutKey } from "./stateful_goal_pairs.mjs";
import { row, runParallel, specs } from "./reward_starvation_protocol.mjs";

const manhattan = (a, b) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]);
const suite = buildGoalPairSuite(101, 24);

// Cells honour their distances, are deterministic, open, train-half only and leak-free.
for (const d of D_LEVELS) for (const g of G_LEVELS) {
  const groups = curriculumPairs(101, d, g, 24);
  assert.deepEqual(groups, curriculumPairs(101, d, g, 24), "cell is deterministic");
  assert.equal(groups.length, 24);
  for (const [a, b] of groups) {
    assert.equal(layoutKey(a), layoutKey(b));
    assert.equal(a.walls.length, 0);
    assert.ok(isTrainKey(layoutKey(a)), "only train-half layout keys");
    if (d !== "open") assert.equal(manhattan(a.start, a.item), d);
    if (g !== "open") for (const t of [a, b]) assert.equal(manhattan(t.item, t.goal), g);
    assert.notDeepEqual(a.goal, b.goal);
    assert.ok(a.goal.every(v => v >= 0 && v < SIDE));
  }
}
assert.deepEqual(curriculumPairs(101, "open", "open", 24), suite.splits.train, "(open, open) is the #216 train split");
const stages = D_LEVELS.flatMap(d => G_LEVELS.map(g => curriculumPairs(101, d, g, 24)));
assert.ok(assertNoLeak(stages, [suite]));
assert.throws(() => assertNoLeak([[suite.splits.dev[0]]], [suite]), /leaks/, "a dev layout is refused");

// Exact budgets, identical task streams for every arm of a cell, frozen scoring at x1.
const opts = { budget: 300, count: 4, repeats: 1 };
const spec = { d: 1, g: 1, stretch: 3, seed: 101 };
const rows = [row({ ...spec, variant: "random" }, opts), row({ ...spec, variant: "native", eta: 0.008 }, opts),
  row({ ...spec, variant: "trace-one-step", eta: 0.016 }, opts)];
for (const r of rows) {
  assert.equal(r.status, "ok", r.reason);
  assert.equal(r.scores.training.decisions, 300);
  assert.equal(r.scores.policyOracleQueries, 0);
  assert.ok(r.scores.frozen.success >= 0 && r.scores.frozen.success <= 1);
}
assert.ok(rows[0].scores.frozen.maxGoalsPerRepeat <= 1, "random is goal-blind");
assert.equal(row({ ...spec, variant: "native", eta: 0.5 }, opts).status, "error", "unknown eta fails");
assert.deepEqual(row({ ...spec, variant: "native", eta: 0.008 }, opts).scores,
  rows[1].scores, "rows are deterministic");

// Trace-one-step differs from native at the same eta (the variant flag is live).
const nat = row({ ...spec, variant: "native", eta: 0.016 }, { ...opts, budget: 3000 });
const one = row({ ...spec, variant: "trace-one-step", eta: 0.016 }, { ...opts, budget: 3000 });
assert.notDeepEqual(nat.scores.training, one.scores.training);

// Parallel execution returns the serial rows in spec order.
const list = specs({ seeds: [101], cells: [[1, 1]], stretches: [1] });
assert.equal(list.length, 7);
const strip = r => ({ ...r, seconds: null });
assert.deepEqual((await runParallel(list, opts, 3)).map(strip), (await runParallel(list, opts, 1)).map(strip));
console.log("reward-starvation protocol tests passed");
