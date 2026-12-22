import { mkdtempSync, realpathSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { findRuntime, runScript } from './runtime.js';

/** The steps of a proof in order: first what goes wrong, then what to write. */
export const stepsOf = (proof) => ['wrong', 'right'].flatMap((as) => [proof[as] ?? []].flat().map((step) => ({ as, ...step })));

/**
 * The script of a step: hidden preparation, the code shown to the reader, and a line that prints the value of `expr` as JSON.
 * The reference shows `code` and `expr` exactly as they run.
 */
export function scriptOf({ lang, before = '', code = '', expr }) {
  return lang === 'py'
    ? `import json as _json\n${before}\n${code}\nprint("\\n=" + _json.dumps(${expr}))\n`
    : `import { createRequire as _cr } from 'node:module'; const require = _cr(process.cwd() + '/');\n${before}\n${code}\nconsole.log('\\n=' + JSON.stringify(${expr}));\n`;
}

/** Why a proof cannot run here, or null. */
export function whyNot(proof, runtime) {
  if (stepsOf(proof).some((step) => step.lang === 'py') && !runtime.python) return 'Python 3 not found';
  const missing = (kind) => (proof[kind] ?? []).filter((name) => !runtime[kind](name));
  if (missing('pip').length) return `Python package ${missing('pip').join(', ')} not found`;
  if (missing('npm').length) return `npm package ${missing('npm').join(', ')} not found`;
  return proof.when?.(runtime) || null;
}

function judge(step, { code, out, err }) {
  if (step.throws) return { pass: code !== 0 && err.includes(step.throws) };
  const line = out.split(/\r?\n/).findLast((text) => text.startsWith('='));
  if (code !== 0 || !line) return { pass: false };
  const value = JSON.parse(line.slice(1));
  return { pass: isDeepStrictEqual(value, step.gives), value };
}

async function runProof(proof, runtime) {
  const cwd = realpathSync.native(mkdtempSync(join(tmpdir(), 'texttraps-')));
  const steps = [];
  try {
    for (const step of stepsOf(proof)) {
      const result = await runScript(step.lang, scriptOf(step), { cwd, runtime });
      steps.push({ as: step.as, expr: step.expr, expected: step.throws ?? step.gives, ...judge(step, result), code: result.code, err: result.err });
    }
  } finally {
    rmSync(cwd, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }
  const packages = Object.fromEntries([...(proof.npm ?? []).map((name) => [name, runtime.npm(name)]), ...(proof.pip ?? []).map((name) => [name, runtime.pip(name)])]);
  return { id: proof.id, status: steps.every((step) => step.pass) ? 'ok' : 'FAIL', ...(Object.keys(packages).length && { packages }), steps };
}

/** Runs proofs, a few at a time. Each result is { id, status: 'ok' | 'FAIL' | 'not run', reason?, packages?, steps? }. */
export async function verify(proofs, { runtime = findRuntime(), jobs = 3, onResult = () => {} } = {}) {
  const results = proofs.map((proof) => ({ id: proof.id, status: 'not run', reason: whyNot(proof, runtime) }));
  const queue = proofs.map((proof, index) => ({ proof, index })).filter(({ index }) => !results[index].reason);
  results.filter((result) => result.reason).forEach(onResult);
  const work = async () => {
    for (let next; (next = queue.shift());) onResult(results[next.index] = await runProof(next.proof, runtime));
  };
  await Promise.all(Array.from({ length: jobs }, work));
  return results;
}
