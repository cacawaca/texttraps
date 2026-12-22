import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { groups, proofs, renderGroup, rules, stepsOf } from '../src/index.js';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8').replaceAll('\r\n', '\n');
const tested = JSON.parse(read('src/tested.json'));
const skill = read('skills/texttraps/SKILL.md');
const ids = new Set(proofs.map((proof) => proof.id));

test('names are unique, every trap has wrong and right code, every step has a value to check', () => {
  assert.equal(ids.size, proofs.length);
  for (const proof of proofs) {
    const steps = stepsOf(proof);
    assert.deepEqual([...new Set(steps.map((step) => step.as))], ['wrong', 'right'], proof.id);
    for (const step of steps) assert.ok(step.expr && (step.throws || step.gives !== undefined), proof.id);
  }
});

test('the reference files are what the proofs generate', () => {
  for (const group of groups) assert.equal(read(`skills/texttraps/references/${group.id}.md`), renderGroup(group, tested), `${group.id}.md: run npm run docs`);
});

test('tested.json covers every proof, and records no failure', () => {
  assert.deepEqual(tested.results.map((result) => result.id).sort(), [...ids].sort());
  assert.deepEqual(tested.results.filter((result) => result.status === 'FAIL'), []);
});

test('a proof that did not run says so in the reference', () => {
  const results = tested.results.map((result) => (result.id === 'rouge-zero' ? { id: result.id, status: 'not run', reason: 'no package' } : result));
  assert.match(renderGroup(groups[0], { ...tested, results }), /### rouge-zero\n.*\n\*\*Not proved on the test PC: no package\.\*\*/);
});

test('the reference shows invisible characters and lone marks as escapes in values', () => {
  const text = groups.map((group) => renderGroup(group, tested)).join('\n');
  assert.doesNotMatch(text.replace(/👨‍👩‍👧/gu, ''), /[\u200B\u2060\u2068\u2069\uFEFF\u202A-\u202E]/u);
});

test('SKILL.md is under 150 lines, names only existing proofs, and leaves no trap out', () => {
  assert.ok(skill.split('\n').length < 150);
  const named = [...skill.replace(/`[^`\n]*`/g, '').matchAll(/\[([a-z0-9-]+(?:, [a-z0-9-]+)*)\](?!\()/g)].flatMap((match) => match[1].split(', '));
  assert.deepEqual(named.filter((name) => !ids.has(name)), []);
  assert.deepEqual([...ids].filter((id) => !named.includes(id)), []);
});

test('every scan rule points to a trap', () => {
  for (const rule of rules) assert.ok(ids.has(rule.trap), rule.id);
});
