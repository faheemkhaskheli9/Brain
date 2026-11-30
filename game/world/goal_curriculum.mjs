// Blueprint v1.3: curriculum cells on the #216 open goal-pair family (#112).
// A cell (d, g) draws open 5x5 layouts whose item is at exact distance d from the start and whose
// paired goals are at exact distance g from the item ("open" = the fixture rule). The (open, open)
// cell IS the #216 train split of that seed. Every other cell uses only layouts whose layoutKey
// digest puts them in the train half, so no curriculum layout can be a dev layout; holdout and
// sealed layouts have walls and cannot match an open layout. assertNoLeak re-checks this exactly.
import { createHash } from "node:crypto";
import { rng } from "./brain.js";
import { SIDE, oracle } from "./stateful_construct.mjs";
import { buildGoalPairSuite, layoutKey, pairedTasks } from "./stateful_goal_pairs.mjs";

export const D_LEVELS = Object.freeze([1, 2, 3, "open"]);
export const G_LEVELS = Object.freeze([1, 2, "open"]);
export const cellName = (d, g) => `d${d}-g${g}`;
const GRID = Array.from({ length: SIDE * SIDE }, (_, i) => [i % SIDE, Math.floor(i / SIDE)]);
const mix = (a, b) => (Math.imul(a >>> 0, 1664525) + b + 1013904223) >>> 0;
const pick = (R, list) => list[Math.floor(R() * list.length)];
const manhattan = (a, b) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]);
const level = v => (v === "open" ? 9 : v);
export const isTrainKey = key => parseInt(createHash("sha256").update(key).digest("hex")[0], 16) < 8;

export function curriculumPairs(seed, d, g, count = 24) {
  if (!D_LEVELS.includes(d) || !G_LEVELS.includes(g) || !Number.isSafeInteger(count) || count < 1)
    throw new Error("invalid curriculum cell");
  if (d === "open" && g === "open") return buildGoalPairSuite(seed, count).splits.train;
  const R = rng(mix(seed, 7001 + 31 * level(d) + level(g))), groups = [], seen = new Set();
  for (let tries = 0; groups.length < count; tries++) {
    if (tries > count * 2000) throw new Error("curriculum generator exhausted " + cellName(d, g));
    const start = pick(R, GRID);
    const items = GRID.filter(c => d === "open" ? manhattan(c, start) > 0 : manhattan(c, start) === d);
    const item = pick(R, items);
    const layout = { id: `cur-${cellName(d, g)}-${seed}-${groups.length}`, start: [...start],
      item: [...item], walls: [] };
    if (!isTrainKey(layoutKey(layout))) continue;
    const tasks = pairedTasks(layout, R, g === "open" ? null : g);
    if (!tasks) continue;
    const id = JSON.stringify([layoutKey(layout), tasks.map(t => t.goal).sort()]);
    if (seen.has(id)) continue;
    for (const t of tasks) if (oracle(t)?.length !== t.maxSteps)
      throw new Error("curriculum shortest path disagrees with simulator");
    seen.add(id);
    groups.push(tasks);
  }
  return groups;
}

// Fails if any curriculum layout key appears in a non-train split of the given suites.
export function assertNoLeak(stages, suites) {
  const banned = new Set();
  for (const suite of suites) for (const [split, groups] of Object.entries(suite.splits))
    if (split !== "train") for (const pair of groups) banned.add(layoutKey(pair[0]));
  for (const stage of stages) for (const pair of stage) {
    if (banned.has(layoutKey(pair[0]))) throw new Error("curriculum layout leaks into evaluation: " +
      layoutKey(pair[0]));
  }
  return true;
}
