// Blueprint v1.2 WP4 (M0d): mutation and noninterference audit for the WP1-WP3 learners.
// Each check must FAIL CLOSED: an injected fault is detected, and honest runs still pass.
import assert from "node:assert/strict";
import { modelDigest } from "./stateful_options.mjs";
import { buildGoalPairSuite, scoreGoalPairs } from "./stateful_goal_pairs.mjs";
import { ARMS, GRIDS, MODE, isLearner, makeLearner, policyFactory, row, train } from
  "./goal_coding_protocol.mjs";
import { sealedSuite } from "./stateful_sealed_families.mjs";
import { confirmRow, frozenPlan } from "./sealed_confirmation.mjs";

const suite = buildGoalPairSuite(104, 3), tasks = suite.splits.train.flat();
const param = arm => GRIDS[arm.split("-")[0]][3];
const digest = L => L.model ? modelDigest(L.model) : L.q ? JSON.stringify([...L.q.values]) :
  Buffer.from(L.net.theta.buffer).toString("base64") + JSON.stringify([L.net.m.slice(0, 8)]);
const score = (arm, L, seed) => scoreGoalPairs(suite.splits.dev, policyFactory(arm, L),
  { mode: MODE[arm], seed, repeats: 2 });

for (const arm of ARMS.filter(isLearner)) {
  // 1. Train-score-train equals train-train: scoring has no side effect on state or RNG streams.
  const a = makeLearner(arm, 104, param(arm), "fanin"), b = makeLearner(arm, 104, param(arm), "fanin");
  train(a, tasks, 104, 200, 3); train(b, tasks, 104, 200, 3);
  const s1 = score(arm, a, 7);
  assert.deepEqual(score(arm, a, 7), s1, `${arm}: repeated frozen scoring differs`);
  train(a, tasks, 105, 150, 3); train(b, tasks, 105, 150, 3);
  assert.equal(digest(a), digest(b), `${arm}: scoring changed later training`);

  // 2. Eval RNG drift is detectable: a different evaluation seed is a different stream.
  if (arm.startsWith("brain") || arm.startsWith("ac")) {
    const runs = [1, 2, 3, 4, 5].map(s => JSON.stringify(score(arm, a, s)));
    assert.ok(new Set(runs).size > 1 || s1.deliveries === 0 || s1.deliveries === s1.episodes,
      `${arm}: evaluation seed has no effect on a stochastic policy`);
  }
}

// 3. Aliasing: mutating an evaluation copy never reaches the trained learner.
{
  const L = makeLearner("brain-absolute", 104, 0.008, "fanin");
  train(L, tasks, 104, 100, 3);
  const before = digest(L);
  const policy = policyFactory("brain-absolute", L)(9);
  assert.ok(policy.act);
  const { cloneForEvaluation } = await import("./stateful_options.mjs");
  const copy = cloneForEvaluation(L.model, 9);
  copy.brains[0].P[0] += 1; copy.brains[0].v[0] += 1; copy.brains[0].eP[0] += 1;
  assert.equal(digest(L), before, "evaluation copy aliases learner arrays");
  const Q = makeLearner("q-relative", 104, 0.2);
  train(Q, tasks, 104, 100, 3);
  const qd = digest(Q), c = Q.q.clone(1);
  for (const v of c.values.values()) v[0] = 99;
  assert.equal(digest(Q), qd, "Q clone aliases its table");
}

// 4. Corrupted state fails closed: a NaN weight is a recorded error row, never a silent score.
{
  const L = makeLearner("brain-absolute", 104, 0.008, "fanin");
  L.model.brains[0].v.fill(NaN);
  assert.throws(() => train(L, tasks, 104, 50, 3), /nonfinite/);
  const N = makeLearner("ac-absolute", 104, 1e-3);
  N.net.theta.fill(NaN);
  assert.throws(() => train(N, tasks, 104, 200, 3), /nonfinite/);
}

// 5. Budget: an extra decision or a short run is impossible; every decision is charged.
for (const budget of [1, 7, 13, 61]) {
  const L = makeLearner("brain-relative", 104, 0.004, "fanin");
  assert.equal(train(L, tasks, 104, budget, 3).decisions, budget);
}

// 6. Changed split fingerprint fails closed: a tampered sealed hash is refused.
{
  const plan = frozenPlan({ wp3: { candidate: "brain-absolute", candidateParam: 0.008,
    strongestControl: "q-relative", controlParam: 0.2 } },
  { budget: 20, stretch: 3, count: 24, repeats: 1, stepNorm: "fanin" });
  const fs = await import("node:fs");
  const { MANIFEST_URL } = await import("./stateful_sealed_families.mjs");
  const raw = fs.readFileSync(MANIFEST_URL, "utf8"), sealed = JSON.parse(raw);
  assert.doesNotThrow(() => sealedSuite(3, 24));
  sealed.familyHashes["3"].maze = "0".repeat(64);
  fs.writeFileSync(MANIFEST_URL, JSON.stringify(sealed));
  try {
    assert.throws(() => sealedSuite(3, 24), /changed/);
    assert.equal(confirmRow("random", null, 3, plan).status, "error", "tampered family must fail the row");
  } finally { fs.writeFileSync(MANIFEST_URL, raw); }
  assert.doesNotThrow(() => sealedSuite(3, 24));
}

// 7. Honest null result stays valid: a learner that never delivers is an ok row with 0 success.
{
  const r = row("brain-blind", 0.001, 104, { count: 2, budget: 30, repeats: 1, stepNorm: "fanin" });
  assert.equal(r.status, "ok");
  assert.ok(r.scores.scattered.success <= 0.5);
}
console.log("M0d audit tests passed");
