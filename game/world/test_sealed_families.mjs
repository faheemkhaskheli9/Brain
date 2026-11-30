// WP3 sealed families: manifest reproduces, families are new topologies, tampering fails closed.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { SIDE, oracle } from "./stateful_construct.mjs";
import { buildGoalPairSuite, layoutKey } from "./stateful_goal_pairs.mjs";
import { FAMILIES, MANIFEST_URL, SEALED_SEEDS, buildSealedSuite, mazeWalls, roomsWalls,
  sealedSuite } from "./stateful_sealed_families.mjs";
import { rng } from "./brain.js";
import { confirmRow, frozenPlan } from "./sealed_confirmation.mjs";

const manifest = JSON.parse(readFileSync(MANIFEST_URL, "utf8"));
assert.deepEqual(manifest.seeds, [...SEALED_SEEDS]);
assert.deepEqual(manifest.families, [...FAMILIES]);
const source = readFileSync(new URL("./stateful_sealed_families.mjs", import.meta.url));
assert.equal(createHash("sha256").update(source).digest("hex"), manifest.generatorSha256,
  "sealed generator source changed after sealing: fork a new version and new sealed set");

// Every sealed seed regenerates bit for bit.
for (const seed of SEALED_SEEDS) assert.doesNotThrow(() => sealedSuite(seed, 24), `seed ${seed}`);
assert.throws(() => sealedSuite(21, 24), /not sealed/);
assert.throws(() => sealedSuite(1, 6), /not sealed/);

// Topology: rooms have two crossing full lines minus 3 doors; mazes have 4 pillars.
for (let s = 0; s < 50; s++) {
  const R = rng(s), rooms = roomsWalls(R), maze = mazeWalls(R);
  assert.equal(rooms.length, 2 * SIDE - 1 - 3);
  for (const [x, y] of [[1, 1], [1, 3], [3, 1], [3, 3]])
    assert.ok(maze.some(w => w[0] === x && w[1] === y), "pillar");
  assert.ok(maze.length === 8 || maze.length === 7);
}

// Pairs are feasible, paired on one layout, and disjoint from the seed's #216 suite.
for (const seed of [1, 7]) {
  const sealed = buildSealedSuite(seed, 24), old = buildGoalPairSuite(seed, 24);
  const oldKeys = new Set(Object.values(old.splits).flat(2).map(layoutKey));
  for (const f of FAMILIES) {
    assert.equal(sealed.splits[f].length, 24);
    for (const [a, b] of sealed.splits[f]) {
      assert.equal(layoutKey(a), layoutKey(b));
      assert.notDeepEqual(a.goal, b.goal);
      assert.equal(oracle(a).length, a.maxSteps);
      assert.ok(!oldKeys.has(layoutKey(a)), "sealed layout collides with #216 suite");
    }
  }
}

// Confirmation rows: smoke on the sealed families with a tiny budget.
const plan = frozenPlan({ wp3: { candidate: "brain-absolute", candidateParam: 0.008,
  strongestControl: "q-relative", controlParam: 0.2 } },
{ budget: 50, stretch: 3, count: 24, repeats: 1, stepNorm: "fanin" });
assert.deepEqual(Object.keys(plan.arms), ["brain-absolute", "q-relative", "random", "heuristic"]);
for (const [arm, p] of Object.entries(plan.arms)) {
  const r = confirmRow(arm, p, 2, plan);
  assert.equal(r.status, "ok", arm + " " + r.reason);
  assert.deepEqual(r.scores.sealedHashes, manifest.familyHashes["2"]);
  assert.equal(r.scores.training.decisions, p === null ? 0 : 50);
  if (arm === "random") for (const f of FAMILIES) assert.ok(r.scores[f].maxGoalsPerRepeat <= 1);
}
assert.equal(confirmRow("random", null, 101, plan).status, "error", "tuning seeds rejected");
console.log("sealed family tests passed");
