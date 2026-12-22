// Blueprint v1.3 WP3: two NEW sealed goal-pair families, hashed before any v1.3 WP2 training.
//   comb   (S1, a topology no earlier protocol generated) one open spine line across the grid
//          (row or column), plus 2-3 non-adjacent open teeth perpendicular to it, each running
//          from the spine to a random length on each side; every other cell is a wall
//   rooms2 (S2) the v1.2 rooms generator with a seed salt never used before; weaker independence
//          than comb because the v1.2 rooms family has been opened (disclosed in blueprint v1.3)
// Same one-drop dynamics, pairing rule (goal-blind ceiling 0.5) and deadline rule as #216.
// Layouts that coincide with this seed's #216 suite or v1.2 sealed suite are rejected.
// No policy is scored on these families unless the v1.3 WP2 learnability gate passes.
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { rng } from "./brain.js";
import { SIDE, oracle } from "./stateful_construct.mjs";
import { physicalFingerprint } from "./stateful_structural.mjs";
import { buildGoalPairSuite, layoutKey, pairedTasks } from "./stateful_goal_pairs.mjs";
import { buildSealedSuite, roomsWalls } from "./stateful_sealed_families.mjs";

export const FAMILIES = Object.freeze(["comb", "rooms2"]);
export const SEALED_SEEDS = Object.freeze(Array.from({ length: 20 }, (_, i) => i + 1));
const mix = (seed, salt) => (Math.imul(seed, 2654435761) + salt + 2246822519) >>> 0;
const int = (R, n) => Math.floor(R() * n);
const digest = v => createHash("sha256").update(v).digest("hex");

export function combWalls(R) {
  const spine = int(R, SIDE), vertical = R() < 0.5, open = new Set();
  const put = (along, across) => open.add(vertical ? `${across},${along}` : `${along},${across}`);
  for (let i = 0; i < SIDE; i++) put(i, spine);
  // Non-adjacent tooth positions along the spine, 2 or 3 of them.
  const options = [[0, 2], [0, 3], [0, 4], [1, 3], [1, 4], [2, 4], [0, 2, 4]];
  for (const t of options[int(R, options.length)]) {
    const up = int(R, spine + 1), down = int(R, SIDE - spine);
    for (let k = 1; k <= up; k++) put(t, spine - k);
    for (let k = 1; k <= down; k++) put(t, spine + k);
  }
  const walls = [];
  for (let y = 0; y < SIDE; y++) for (let x = 0; x < SIDE; x++) {
    if (!open.has(`${x},${y}`)) walls.push([x, y]);
  }
  return walls;
}

const free = walls => {
  const w = new Set(walls.map(([x, y]) => y * SIDE + x)), out = [];
  for (let y = 0; y < SIDE; y++) for (let x = 0; x < SIDE; x++) if (!w.has(y * SIDE + x)) out.push([x, y]);
  return out;
};

export function buildSealedSuiteV13(seed, count = 24) {
  if (!Number.isSafeInteger(seed) || seed < 0 || !Number.isSafeInteger(count) || count < 1)
    throw new Error("invalid sealed-family request");
  const seen = new Set([...Object.values(buildGoalPairSuite(seed, count).splits).flat(2),
    ...Object.values(buildSealedSuite(seed, count).splits).flat(2)].map(layoutKey));
  const splits = {}, generation = {};
  for (const [index, family] of FAMILIES.entries()) {
    const R = rng(mix(seed, 13001 + index * 104729)), groups = [];
    const audit = { candidates: 0, oracleQueries: 0, collisions: 0 };
    while (groups.length < count) {
      if (++audit.candidates > count * 1000) throw new Error("sealed generator exhausted " + family);
      const walls = family === "comb" ? combWalls(R) : roomsWalls(R), cells = free(walls);
      const start = cells[int(R, cells.length)], item = cells[int(R, cells.length)];
      const layout = { id: `${family}-${seed}-${groups.length}`, start: [...start], item: [...item], walls };
      const key = layoutKey(layout);
      if (seen.has(key)) { audit.collisions++; continue; }
      const tasks = pairedTasks(layout, R);
      if (!tasks) continue;
      for (const task of tasks) {
        audit.oracleQueries++;
        if (oracle(task)?.length !== task.maxSteps) throw new Error("sealed route disagrees with simulator");
      }
      seen.add(key);
      groups.push(tasks);
    }
    splits[family] = groups;
    generation[family] = audit;
  }
  const familyHashes = Object.fromEntries(FAMILIES.map(f =>
    [f, digest(JSON.stringify(splits[f].map(pair => pair.map(physicalFingerprint))))]));
  return { splits, manifest: { familyHashes, generation } };
}

export const MANIFEST_URL = new URL("../../research/results/m0c-sealed-families-v13-manifest-2026-11-30.json",
  import.meta.url);
export function sealedSuiteV13(seed, count = 24, manifest = JSON.parse(readFileSync(MANIFEST_URL, "utf8"))) {
  if (manifest.count !== count || !manifest.familyHashes[seed]) throw new Error("seed or count not sealed");
  const suite = buildSealedSuiteV13(seed, count);
  for (const f of FAMILIES)
    if (suite.manifest.familyHashes[f] !== manifest.familyHashes[seed][f])
      throw new Error(`sealed family ${f} changed for seed ${seed}`);
  return suite;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const out = process.argv[2], count = 24;
  if (!out) throw new Error("usage: node game/world/stateful_sealed_families_v13.mjs MANIFEST.json");
  const familyHashes = {}, generation = {};
  for (const seed of SEALED_SEEDS) {
    const s = buildSealedSuiteV13(seed, count);
    familyHashes[seed] = s.manifest.familyHashes;
    generation[seed] = s.manifest.generation;
  }
  const record = { schema: "m0c-sealed-families/1", families: FAMILIES, seeds: SEALED_SEEDS, count,
    generatorSha256: digest(readFileSync(new URL(import.meta.url))), familyHashes, generation,
    note: "v1.3 WP3. Sealed before v1.3 WP2 training; scored only if the WP2 gate passes." };
  (await import("node:fs")).writeFileSync(out, JSON.stringify(record, null, 2) + "\n");
  console.log("sealed", SEALED_SEEDS.length, "seeds x", FAMILIES.length, "families");
}
