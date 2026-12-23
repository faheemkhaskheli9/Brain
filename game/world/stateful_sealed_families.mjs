// Blueprint v1.2 WP3: two sealed goal-pair families from a SECOND generator, structurally
// distinct from the #216 open/scattered/barrier layouts. Same one-drop dynamics, same pairing
// rule (counterfactual goals with exclusive first carrying moves, goal-blind ceiling 0.5) and the
// same deadline rule (shortest route + 2), so only the layout topology is new.
//   rooms  two crossing wall lines split the grid into four rooms; three of the four wall
//          segments get one door, the fourth is closed (the rooms stay connected)
//   maze   nodes at even coordinates (3 x 3); odd-odd cells are pillars; a random spanning tree
//          opens edges, every other edge cell is a wall; with probability 1/2 one extra edge opens
// Generator-only oracle calls certify feasibility. Hashes of seeds 1-20 are sealed in
// research/results/m0c-sealed-families-manifest-2026-11-30.json before any WP3 training.
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { rng } from "./brain.js";
import { SIDE, oracle } from "./stateful_construct.mjs";
import { physicalFingerprint } from "./stateful_structural.mjs";
import { buildGoalPairSuite, layoutKey, pairedTasks } from "./stateful_goal_pairs.mjs";

export const FAMILIES = Object.freeze(["rooms", "maze"]);
export const SEALED_SEEDS = Object.freeze(Array.from({ length: 20 }, (_, i) => i + 1));
const mix = (seed, salt) => (Math.imul(seed, 2246822519) + salt + 374761393) >>> 0;
const int = (R, n) => Math.floor(R() * n);
const digest = v => createHash("sha256").update(v).digest("hex");
const cellsFree = walls => {
  const w = new Set(walls.map(([x, y]) => y * SIDE + x)), out = [];
  for (let y = 0; y < SIDE; y++) for (let x = 0; x < SIDE; x++) if (!w.has(y * SIDE + x)) out.push([x, y]);
  return out;
};

export function roomsWalls(R) {
  const c = 1 + int(R, SIDE - 2), r = 1 + int(R, SIDE - 2), walls = new Map();
  const add = (x, y) => walls.set(y * SIDE + x, [x, y]);
  for (let i = 0; i < SIDE; i++) { add(c, i); add(i, r); }
  const segments = [
    Array.from({ length: r }, (_, y) => [c, y]),
    Array.from({ length: SIDE - r - 1 }, (_, i) => [c, r + 1 + i]),
    Array.from({ length: c }, (_, x) => [x, r]),
    Array.from({ length: SIDE - c - 1 }, (_, i) => [c + 1 + i, r]),
  ];
  const closed = int(R, 4);
  segments.forEach((seg, i) => {
    if (i === closed) return;
    const [x, y] = seg[int(R, seg.length)];
    walls.delete(y * SIDE + x);
  });
  return [...walls.values()];
}

export function mazeWalls(R) {
  const nodes = 3, id = (i, j) => j * nodes + i, seen = new Set([0]), open = new Set();
  const edgeCell = (a, b) => {
    const [ai, aj] = [a % nodes, Math.floor(a / nodes)], [bi, bj] = [b % nodes, Math.floor(b / nodes)];
    return [ai + bi, aj + bj];   // node (i, j) sits at cell (2i, 2j)
  };
  const neighbours = n => {
    const i = n % nodes, j = Math.floor(n / nodes), out = [];
    if (i > 0) out.push(id(i - 1, j)); if (i < nodes - 1) out.push(id(i + 1, j));
    if (j > 0) out.push(id(i, j - 1)); if (j < nodes - 1) out.push(id(i, j + 1));
    return out;
  };
  const stack = [0];
  while (stack.length) {
    const n = stack[stack.length - 1], next = neighbours(n).filter(m => !seen.has(m));
    if (!next.length) { stack.pop(); continue; }
    const m = next[int(R, next.length)];
    seen.add(m); open.add(edgeCell(n, m).join(",")); stack.push(m);
  }
  const all = [];
  for (let n = 0; n < nodes * nodes; n++) for (const m of neighbours(n)) if (m > n) all.push(edgeCell(n, m));
  if (R() < 0.5) {
    const closedEdges = all.filter(e => !open.has(e.join(",")));
    open.add(closedEdges[int(R, closedEdges.length)].join(","));
  }
  const walls = all.filter(e => !open.has(e.join(",")));
  for (const x of [1, 3]) for (const y of [1, 3]) walls.push([x, y]);
  return walls;
}

// count pairs per family. Collisions with this seed's #216 suite, or across families, are rejected.
export function buildSealedSuite(seed, count = 24) {
  if (!Number.isSafeInteger(seed) || seed < 0 || !Number.isSafeInteger(count) || count < 1)
    throw new Error("invalid sealed-family request");
  const seen = new Set(Object.values(buildGoalPairSuite(seed, count).splits).flat(2).map(layoutKey));
  const splits = {}, generation = {};
  for (const [index, family] of FAMILIES.entries()) {
    const R = rng(mix(seed, 9001 + index * 7919)), groups = [];
    const audit = { candidates: 0, oracleQueries: 0, collisions: 0 };
    while (groups.length < count) {
      if (++audit.candidates > count * 500) throw new Error("sealed generator exhausted " + family);
      const walls = family === "rooms" ? roomsWalls(R) : mazeWalls(R), free = cellsFree(walls);
      const start = free[int(R, free.length)], item = free[int(R, free.length)];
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

export const MANIFEST_URL = new URL("../../research/results/m0c-sealed-families-manifest-2026-11-30.json",
  import.meta.url);
// Throws unless the regenerated suite matches the sealed hashes.
export function sealedSuite(seed, count = 24) {
  const sealed = JSON.parse(readFileSync(MANIFEST_URL, "utf8"));
  if (sealed.count !== count || !sealed.familyHashes[seed]) throw new Error("seed or count not sealed");
  const suite = buildSealedSuite(seed, count);
  for (const f of FAMILIES)
    if (suite.manifest.familyHashes[f] !== sealed.familyHashes[seed][f])
      throw new Error(`sealed family ${f} changed for seed ${seed}`);
  return suite;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const out = process.argv[2], count = 24;
  if (!out) throw new Error("usage: node game/world/stateful_sealed_families.mjs MANIFEST.json");
  const familyHashes = {}, generation = {};
  for (const seed of SEALED_SEEDS) {
    const s = buildSealedSuite(seed, count);
    familyHashes[seed] = s.manifest.familyHashes;
    generation[seed] = s.manifest.generation;
  }
  const source = readFileSync(new URL(import.meta.url));
  const record = { schema: "m0c-sealed-families/1", families: FAMILIES, seeds: SEALED_SEEDS, count,
    generatorSha256: digest(source), familyHashes, generation,
    note: "Sealed before WP3 training. Regenerating must reproduce these hashes." };
  (await import("node:fs")).writeFileSync(out, JSON.stringify(record, null, 2) + "\n");
  console.log("sealed", SEALED_SEEDS.length, "seeds x", FAMILIES.length, "families");
}
