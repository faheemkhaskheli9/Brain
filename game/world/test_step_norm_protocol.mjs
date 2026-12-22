// WP1 step-window protocol: window/choice rules on synthetic rows, then a tiny real smoke run.
import assert from "node:assert/strict";
import { ARMS, DEV_SEEDS, ETAS, MODES, choose, label, runProtocol, summarize } from
  "./step_norm_protocol.mjs";

assert.deepEqual(MODES, ["fixed", "fanin"]);
assert.ok(DEV_SEEDS.every(s => s > 100), "dev seeds disjoint from evaluation seeds 1-20");
const etas = [0.001, 0.002, 0.004, 0.008];
const fake = (mode, arm, devs, errs = []) => etas.flatMap((eta, i) => [1, 2].map(seed =>
  errs.includes(i) && seed === 2
    ? { arm: label(mode, arm, eta), seed, status: "error", scores: {} }
    : { arm: label(mode, arm, eta), seed, status: "ok", scores: { dev: { success: devs[i] } } }));

// Window: contiguous, no divergence, >= half the best, > 0.
let s = summarize(fake("fixed", "native", [0.1, 0.3, 0.5, 0.2]), "fixed", "native", etas);
assert.equal(s.bestEta, 0.004);
assert.deepEqual(s.window, [0.002, 0.004]);
assert.equal(s.windowWidth, 2);
s = summarize(fake("fixed", "native", [0.3, 0.3, 0.5, 0.5], [2]), "fixed", "native", etas);
assert.equal(s.bestEta, 0.008, "a diverged seed scores 0, so 0.004 averages 0.25");
assert.deepEqual(s.window, [0.008, 0.008], "diverged neighbour ends the window");
assert.equal(s.atGridEdge, true);
s = summarize(fake("fixed", "native", [0, 0, 0, 0]), "fixed", "native", etas);
assert.equal(s.windowWidth, 0, "nothing learns: no window");
assert.equal(s.window, null);
// Ties -> smaller eta.
assert.equal(summarize(fake("fanin", "x", [0.4, 0.4, 0, 0]), "fanin", "x", etas).bestEta, 0.001);

// Choice: wider window wins, then higher best, then fixed.
const sum = (mode, arm, w, best) => ({ mode, arm, windowWidth: w, bestDev: best, bestEta: 0.004,
  window: w ? [0.004, 0.004] : null });
const chosen = choose(ARMS.flatMap(arm => [sum("fixed", arm, 2, 0.5),
  sum("fanin", arm, arm === "native" ? 3 : 2, arm === "no-hidden" ? 0.6 : 0.5)]));
assert.equal(chosen.native.mode, "fanin");
assert.equal(chosen["no-hidden"].mode, "fanin");
assert.equal(chosen["trace-one-step"].mode, "fixed", "full tie keeps fixed");
assert.equal(chosen.native.exit, "PASS");
assert.equal(choose(ARMS.flatMap(a => [sum("fixed", a, 1, 0.5), sum("fanin", a, 0, 0)]))
  .native.exit, "NEGATIVE");

// Real smoke: every mode x arm x eta x seed row exists, budgets exact, nothing touches eval.
const res = runProtocol({ seeds: [101], etas: [0.004, 0.016], budget: 40, repeats: 1 });
assert.equal(res.rows.length, MODES.length * ARMS.length * 2);
for (const r of res.rows) {
  assert.equal(r.split, "dev-step-window");
  if (r.status === "ok") {
    assert.equal(r.scores.training.decisions, 40);
    assert.ok(MODES.includes(r.scores.training.stepNorm));
    if (r.scores.mode === "fixed") assert.ok(Math.abs(r.scores.training.meanActorStep - r.scores.eta) < 1e-12);
    else assert.ok(r.scores.training.meanActorStep <= r.scores.eta + 1e-12, "fanin divisor >= 1");
  }
}
assert.equal(res.summaries.length, MODES.length * ARMS.length);
assert.equal(ETAS.length, 10);
console.log("step-norm protocol tests passed");
