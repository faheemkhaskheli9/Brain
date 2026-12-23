// Compare deterministic evidence across two result files, not their wall-clock metadata.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const ANALYSIS_SCHEMAS = new Set([
  'brain-m0c-matched-step-credit/1',
  'brain-m0c-own-step-transfer/1',
]);

function canonical(value) {
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  if (value !== null && typeof value === 'object') {
    return `{${Object.keys(value).sort().map(k => `${JSON.stringify(k)}:${canonical(value[k])}`).join(',')}}`;
  }
  return JSON.stringify(value);
}

function omit(object, keys) {
  return Object.fromEntries(Object.entries(object).filter(([key]) => !keys.includes(key)));
}

// This is a comparison, not a replacement for result_schema.py or an analyzer.
// Provenance must be checked independently; never infer ancestry from these hashes.
// Output path and script location are not evidence; every other argument is kept in order.
function normalizeCommand(command) {
  const words = command.replace(/ --out \S+/, ' --out <output>').split(' ');
  if (words[0] === 'node' && words[1]) {
    // An absolute script path becomes repo-relative: D:\x\Brain-r0\game\a.mjs -> game/a.mjs.
    const script = words[1].replaceAll('\\', '/');
    const at = Math.max(script.lastIndexOf('/game/'), script.lastIndexOf('/research/'));
    words[1] = at >= 0 ? script.slice(at + 1) : script;
  }
  return words.join(' ');
}

export function fingerprint(document, { ignoreRuntime = false } = {}) {
  if (!document || typeof document !== 'object' || Array.isArray(document)) throw new Error('expected an object');
  let evidence;
  if (document.schema === 'brain-result/1') {
    if (!Array.isArray(document.runs) || !document.runs.length || !document.metrics ||
        !Object.keys(document.metrics).length || typeof document.command !== 'string' ||
        typeof document.commit !== 'string' || typeof document.created !== 'string') {
      throw new Error('incomplete result record');
    }
    const runs = document.runs.map(row => {
      if (!row || typeof row !== 'object' || Array.isArray(row)) throw new Error('invalid run row');
      return omit(row, ['seconds']);
    });
    evidence = {
      ...omit(document, ['commit', 'created', 'command', 'runs']),
      command: normalizeCommand(document.command),
      runs,
    };
    // Opt-in only: a toolchain change is reported separately, never silently accepted.
    if (ignoreRuntime && evidence.environment) evidence.environment = omit(evidence.environment, ['runtime']);
  } else if (ANALYSIS_SCHEMAS.has(document.schema)) {
    if (typeof document.sourceCommit !== 'string') throw new Error('missing analysis sourceCommit');
    evidence = omit(document, ['sourceCommit']);
  } else {
    throw new Error(`unsupported schema: ${document.schema}`);
  }
  return createHash('sha256').update(canonical(evidence)).digest('hex');
}

function load(path, options) {
  const doc = JSON.parse(readFileSync(path, 'utf8'));
  return { path, source: doc.commit ?? doc.sourceCommit, runtime: doc.environment?.runtime, sha256: fingerprint(doc, options) };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const flag = '--ignore-runtime';
    const ignoreRuntime = process.argv.includes(flag);
    const args = process.argv.slice(2).filter(a => a !== flag);
    if (args.length !== 2) throw new Error(`usage: node research/audit_result_rerun.mjs [${flag}] REFERENCE.json RERUN.json`);
    const [reference, rerun] = args.map(path => load(path, { ignoreRuntime }));
    const match = reference.sha256 === rerun.sha256;
    console.log(JSON.stringify({ match, ignoreRuntime, reference, rerun }, null, 2));
    if (!match) process.exitCode = 1;
  } catch (error) {
    console.error(error.message);
    process.exitCode = 2;
  }
}
