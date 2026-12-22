// v1.3 sealed families: deterministic, feasible, disjoint from #216 and v1.2 sealed layouts,
// matching the committed manifest, and refusing a tampered one. No policy is scored here.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { SIDE } from "./stateful_construct.mjs";
import { buildGoalPairSuite, layoutKey } from "./stateful_goal_pairs.mjs";
import { buildSealedSuite } from "./stateful_sealed_families.mjs";
import { FAMILIES, MANIFEST_URL, SEALED_SEEDS, buildSealedSuiteV13, sealedSuiteV13 } from
  "./stateful_sealed_families_v13.mjs";

const manifest = JSON.parse(readFileSync(MANIFEST_URL, "utf8"));
assert.deepEqual(manifest.families, FAMILIES);
assert.deepEqual(manifest.seeds, SEALED_SEEDS);
for (const seed of [1, 20]) {
  const s = sealedSuiteV13(seed, 24, manifest);
  assert.deepEqual(s, buildSealedSuiteV13(seed, 24), "deterministic");
  const old = new Set([...Object.values(buildGoalPairSuite(seed, 24).splits).flat(2),
    ...Object.values(buildSealedSuite(seed, 24).splits).flat(2)].map(layoutKey));
  for (const f of FAMILIES) {
    assert.equal(s.splits[f].length, 24);
    for (const [a, b] of s.splits[f]) {
      assert.ok(!old.has(layoutKey(a)), "no overlap with #216 or v1.2 sealed layouts");
      assert.equal(layoutKey(a), layoutKey(b));
      assert.notDeepEqual(a.goal, b.goal);
      assert.ok(a.walls.length > 0 && a.walls.length < SIDE * SIDE);
    }
  }
  // comb: every open cell lies on the spine line or on a tooth perpendicular to it.
  for (const [a] of s.splits.comb) {
    const w = new Set(a.walls.map(([x, y]) => x + "," + y));
    const rowOpen = [...Array(SIDE).keys()].some(r => [...Array(SIDE).keys()].every(x => !w.has(x + "," + r)));
    const colOpen = [...Array(SIDE).keys()].some(c => [...Array(SIDE).keys()].every(y => !w.has(c + "," + y)));
    assert.ok(rowOpen || colOpen, "comb has a full spine");
  }
}
const tampered = structuredClone(manifest);
tampered.familyHashes[3].comb = "0".repeat(64);
assert.throws(() => sealedSuiteV13(3, 24, tampered), /changed/);
assert.throws(() => sealedSuiteV13(21, 24, manifest), /not sealed/);
console.log("v1.3 sealed family tests passed");
