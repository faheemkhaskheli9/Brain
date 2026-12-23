// GAINS.stepNorm (blueprint v1.2 WP1): what learn() and sleep() divide lrP/lrV by.
import assert from "node:assert/strict";
import { GAINS, Hippocampus, World, rng } from "./brain.js";
import { createModel } from "./stateful_options.mjs";
import { makeModel } from "./stateful_credit_protocol.mjs";
import { STEP_NORMS, normLearn, train } from "./matched_step_credit_protocol.mjs";
import { ALLOWED, initial } from "./stateful_construct.mjs";
import { sense, taskFor } from "./stateful_credit_protocol.mjs";

assert.equal(GAINS.stepNorm, "legacy", "Brain World default must stay legacy");
assert.deepEqual(STEP_NORMS, ["fixed", "fanin"]);

const brain = () => createModel(7, "flat").brains[0];
const withMode = (mode, fn) => {
  const saved = GAINS.stepNorm;
  GAINS.stepNorm = mode;
  try { return fn(); } finally { GAINS.stepNorm = saved; }
};

// Divisors on synthetic features: n active units of amplitude c, the rest silent.
const feat = (n, c, width) => { const h = new Float32Array(width); h.fill(c, 0, n); return h; };
{
  const b = brain();
  b.hh = 50;
  assert.equal(withMode("legacy", () => b.stepDivisor(null)), 51);
  assert.equal(withMode("fixed", () => b.stepDivisor(feat(10, 2, 100))), 1);
  // fanin ignores the number of units and silent units: width independent.
  for (const [n, width] of [[4, 10], [40, 100], [400, 4000]])
    assert.equal(withMode("fanin", () => b.stepDivisor(feat(n, 0.5, width))), 1.25, `${n}/${width}`);
  assert.equal(withMode("fanin", () => b.stepDivisor(new Float32Array(64))), 1, "zero activity");
  assert.ok(withMode("fanin", () => b.stepDivisor(feat(3, 1e3, 8))) > 1, "high activity bounded");
  assert.throws(() => withMode("nope", () => b.stepDivisor(feat(1, 1, 1))), /unknown GAINS.stepNorm/);
}

// One learn() step applies exactly lr / divisor to the actor, for each mode.
function oneStep(mode) {
  const b = makeModel(3, "native").brains[0], task = taskFor([1, 1], "train");
  b.learning = true;
  b.act(b.encode(sense(task, initial(task), "native"), 0), ALLOWED);
  const before = Float32Array.from(b.P), eP = Float32Array.from(b.eP);
  const next = b.encode(sense(task, initial(task), "native"), 0);
  const delta = 0.3 + GAINS.gamma * b.value(next) - b.value(b.h);
  let a;
  withMode(mode, () => {
    const saved = [GAINS.lrP, GAINS.lrV];
    GAINS.lrP = GAINS.lrV = 0.01;
    try {
      if (mode === "legacy") {
        let hh = 0;
        for (let i = 0; i < b.nH; i++) hh += b.h[i] * b.h[i];
        a = 0.01 / (1 + (b.hh ? 0.99 * b.hh + 0.01 * hh : hh));
      } else a = 0.01 / b.stepDivisor(b.h);
      b.learn(0.3, next, false);
    } finally { [GAINS.lrP, GAINS.lrV] = saved; }
  });
  const expect = Float32Array.from(before, (w, i) => w + a * delta * eP[i]);
  assert.deepEqual(b.P, expect, `${mode}: actor update is lr / divisor * delta * trace`);
  return a;
}
const steps = Object.fromEntries(["legacy", "fixed", "fanin"].map(m => [m, oneStep(m)]));
assert.equal(steps.fixed, 0.01);
assert.ok(steps.legacy < steps.fanin && steps.fanin <= steps.fixed, JSON.stringify(steps));

// normLearn restores GAINS even when learn() throws, and rejects bad inputs.
{
  const saved = [GAINS.lrP, GAINS.lrV, GAINS.stepNorm];
  const b = brain();
  b.learn = () => { throw new Error("boom"); };
  assert.throws(() => normLearn(b, 0.01, "fixed", 0, null, true), /boom/);
  assert.deepEqual([GAINS.lrP, GAINS.lrV, GAINS.stepNorm], saved);
  assert.throws(() => normLearn(b, 0, "fixed", 0, null, true), /invalid/);
  assert.throws(() => normLearn(b, 0.01, "legacy", 0, null, true), /invalid/);
}

// "fixed" in Brain is the matched-step protocol's external rescaling, up to float rounding.
{
  const a = makeModel(5, "native"), b = makeModel(5, "native");
  const ta = train(a, "native", "dev", 5, 300, 0.004);
  const tb = train(b, "native", "dev", 5, 300, 0.004, undefined, "fixed");
  assert.equal(ta.decisions, tb.decisions);
  let maxDiff = 0;
  for (let i = 0; i < a.brains[0].P.length; i++)
    maxDiff = Math.max(maxDiff, Math.abs(a.brains[0].P[i] - b.brains[0].P[i]));
  assert.ok(maxDiff < 1e-4, "fixed vs matched max |dP| " + maxDiff);
  assert.ok(Math.abs(tb.meanActorStep - 0.004) < 1e-12, "fixed applies eta exactly");
}

// fanin is width independent: native and no-hidden get similar divisors, legacy differs ~10x.
{
  const legacy = [], fanin = [];
  for (const arm of ["native", "no-hidden"]) {
    const b = makeModel(9, arm).brains[0], task = taskFor([1, 1], "train");
    b.act(b.encode(sense(task, initial(task), "native"), 0), ALLOWED);
    let hh = 0;
    for (let i = 0; i < b.nH; i++) hh += b.h[i] * b.h[i];
    legacy.push(1 + hh);
    fanin.push(withMode("fanin", () => b.stepDivisor(b.h)));
  }
  assert.ok(legacy[0] / legacy[1] > 3, "legacy divisor grows with hidden activity " + legacy);
  assert.ok(Math.max(...fanin) / Math.min(...fanin) < 3, "fanin divisor near width independent " + fanin);
}

// Training under each new mode stays finite over a short run.
for (const mode of STEP_NORMS) {
  const m = makeModel(11, "native"), t = train(m, "native", "dev", 11, 400, 0.004, undefined, mode);
  assert.equal(t.decisions, 400);
  assert.ok(m.brains[0].P.every(Number.isFinite), mode);
}
// sleep(): fixed and fanin replay finite updates; fanin uses each sample's own divisor.
for (const mode of ["legacy", ...STEP_NORMS]) {
  const w = new World(1), b = w.brain, m = new Hippocampus(64, b.nIn), x = w.sense();
  m.epId = 1;
  for (let i = 0; i < 8; i++) m.store(x, 0, 0, 1, (i % 3) - 1, 0.5, i === 7 ? 1 : 0, false);
  const before = Float32Array.from(b.v);
  withMode(mode, () => b.sleep(m, 20, rng(3)));
  assert.ok(b.v.every(Number.isFinite), mode);
  assert.ok(b.v.some((v, i) => v !== before[i]), mode + " sleep moved the critic");
}
console.log("step-norm tests passed");
