import assert from 'node:assert/strict';
import { fingerprint } from './audit_result_rerun.mjs';

const base = {
  schema: 'brain-result/1', experiment: 'example', commit: 'abc', created: '2026-11-25',
  command: 'node experiment.mjs --out old.json', environment: { runtime: 'node 22' },
  config: { seed: 1 }, budgets: { decisions: 20 }, metrics: { success: 'higher' },
  runs: [
    { arm: 'a', seed: 1, status: 'ok', scores: { success: 1 }, seconds: 2 },
    { arm: 'a', seed: 2, status: 'error', reason: 'diverged', scores: {}, seconds: 3 },
  ],
};
const digest = fingerprint(base);
const mutate = f => { const doc = structuredClone(base); f(doc); return fingerprint(doc); };
assert.equal(digest, mutate(x => {
  x.commit = 'def'; x.created = '2026-11-30'; x.command = 'node experiment.mjs --out /tmp/new.json';
  x.runs[0].seconds = 900;
}));
assert.equal(digest, fingerprint(Object.fromEntries(Object.entries(base).reverse())));
for (const change of [
  x => { x.runs[0].scores.success = 0; },
  x => { x.runs.pop(); },
  x => { x.runs[1].reason = 'other'; },
  x => { x.budgets.decisions++; },
  x => { x.config.seed++; },
  x => { x.command = 'node experiment.mjs --other --out old.json'; },
  x => { x.environment.runtime = 'node 23'; },
  x => { x.runs.reverse(); },
]) assert.notEqual(digest, mutate(change));
assert.throws(() => mutate(x => { x.runs = []; }));
assert.throws(() => mutate(x => { x.metrics = {}; }));
assert.throws(() => mutate(x => { x.schema = 'unknown'; }));
const analysis = { schema: 'brain-m0c-own-step-transfer/1', sourceCommit: 'abc', scores: [0, 1] };
assert.equal(fingerprint(analysis), fingerprint({ ...analysis, sourceCommit: 'def' }));
assert.notEqual(fingerprint(analysis), fingerprint({ ...analysis, scores: [1, 1] }));
assert.throws(() => fingerprint({ ...analysis, sourceCommit: null }));
console.log('16 audit assertions passed');
