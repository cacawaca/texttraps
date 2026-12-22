import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { isAbsolute, join, relative } from 'node:path';
import { after, test } from 'node:test';
import { findRuntime, proofs, stepsOf, verify } from '../src/index.js';

const modules = mkdtempSync(join(tmpdir(), 'texttraps-test-'));
after(() => rmSync(modules, { recursive: true, force: true }));
const install = (name, code) => {
  mkdirSync(join(modules, name));
  writeFileSync(join(modules, name, 'package.json'), JSON.stringify({ name, version: '9.9.9', main: 'index.cjs' }));
  writeFileSync(join(modules, name, 'index.cjs'), code);
};
const runtime = findRuntime({ modules });
const pick = (...ids) => proofs.filter((proof) => ids.includes(proof.id));

// A part of the set, to keep the suite short. CI also runs all of them: `node bin/texttraps.js verify`.
const PYTHON_SAMPLE = ['py-word-class', 'sql-lower', 'bom-first-column', 'requests-latin1'];

test('the proofs in JavaScript without packages hold here, and a few in Python', async () => {
  const chosen = proofs.filter((proof) => !proof.npm && (PYTHON_SAMPLE.includes(proof.id) || (!proof.pip && stepsOf(proof).every((step) => step.lang === 'js'))));
  const results = await verify(chosen, { runtime });
  assert.deepEqual(results.filter((result) => result.status === 'FAIL').map(({ id, steps }) => ({ id, steps: steps.filter((step) => !step.pass) })), []);
  assert.ok(results.filter((result) => result.status === 'ok').length >= 30);
});

test('a missing package or a missing Python means "not run", never "ok"', async () => {
  const [lunr] = await verify(pick('lunr-empty'), { runtime });
  assert.deepEqual([lunr.status, lunr.reason], ['not run', 'npm package lunr not found']);
  const noPython = { ...runtime, python: null, pip: () => null };
  const results = await verify(proofs.filter((proof) => stepsOf(proof).some((step) => step.lang === 'py')), { runtime: noPython });
  assert.ok(results.length > 20 && results.every((result) => result.status === 'not run' && result.reason === 'Python 3 not found'));
});

test('the proof fails when a library has fixed itself', async () => {
  install('multer', `module.exports = () => ({ single: () => (req, res, next) => { req.resume(); req.on('end', () => { req.file = { originalname: 'отчёт.pdf' }; next(); }); } });`);
  const [result] = await verify(pick('multer-name'), { runtime });
  assert.equal(result.status, 'FAIL');
  assert.deepEqual(result.steps.map((step) => step.pass), [false, false]);
  assert.deepEqual(result.packages, { multer: '9.9.9' });
});

test('a false claim, a crash, a wrong error and silence are failures', async () => {
  const right = (step) => ({ lang: 'js', ...step });
  const results = await verify([
    { id: 'false', right: right({ expr: '1 + 1', gives: 3 }) },
    { id: 'crash', right: right({ expr: 'nothing.here', gives: 1 }) },
    { id: 'other-error', right: right({ expr: 'nothing.here', throws: 'TypeError' }) },
    { id: 'no-error', right: right({ expr: '1', throws: 'TypeError' }) },
    { id: 'silent', right: right({ code: 'process.exit(0)', expr: '1', gives: 1 }) },
    { id: 'good', right: right({ expr: "'é'", gives: 'é' }) },
  ], { runtime });
  assert.deepEqual(results.map((result) => result.status), ['FAIL', 'FAIL', 'FAIL', 'FAIL', 'FAIL', 'ok']);
});

test('proofs leave no temporary folders', async () => {
  const before = new Set(readdirSync(tmpdir()).filter((name) => /^texttraps-(?!test)/.test(name)));
  await verify(pick('bom-json', 'file-url-path'), { runtime });
  assert.deepEqual(readdirSync(tmpdir()).filter((name) => /^texttraps-(?!test)/.test(name) && !before.has(name)), []);
});

test('a relative path to Python still works when proofs run in another folder', { skip: !runtime.python && 'Python 3 not found' }, () => {
  const exe = spawnSync(runtime.python.command[0], [...runtime.python.command.slice(1), '-c', 'import sys; print(sys.executable)'], { encoding: 'utf8' }).stdout.trim();
  const path = relative(process.cwd(), exe);
  assert.ok(isAbsolute(findRuntime({ python: path }).python.command[0]));
});
