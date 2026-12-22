import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';

const bin = fileURLToPath(new URL('../bin/texttraps.js', import.meta.url));
const run = (...args) => spawnSync(process.execPath, [bin, ...args], { encoding: 'utf8' });

test('bad usage exits with 2', () => {
  for (const args of [[], ['nonsense'], ['--nope'], ['docs', 'x']]) {
    const result = run(...args);
    assert.equal(result.status, 2, args.join(' '));
    assert.match(result.stderr, /Usage:/);
  }
});

test('mistakes give one line, not a stack', () => {
  for (const args of [['show'], ['show', 'no-such'], ['verify', 'no-such'], ['verify', '--jobs', '0'], ['verify', '--modules', 'no-such-folder'], ['verify', '--python', 'no-such-python'], ['scan'], ['scan', 'no-such-folder'], ['scan', '.', '--skip', 'no-such']]) {
    const result = run(...args);
    assert.equal(result.status, 2, args.join(' '));
    assert.equal(result.stderr.trim().split('\n').length, 1, args.join(' '));
  }
});

test('list filters, also with other letters; show prints the checked value', () => {
  assert.match(run('list', 'slugify', 'django').stdout, /^django-slugify +/);
  assert.match(run('list', 'ОТЧЁТ').stdout, /secure-filename/);
  assert.match(run('show', 'js-word-class').stdout, /-> \[null,\["na","ve","caf"\]\]/);
});

test('the own source passes the scan', () => {
  const result = run('scan', fileURLToPath(new URL('../src/verify.js', import.meta.url)), fileURLToPath(new URL('../bin', import.meta.url)));
  assert.equal(result.status, 0, result.stdout);
});

test('scan exits with 1 and names the trap', () => {
  const dir = mkdtempSync(join(tmpdir(), 'texttraps-test-'));
  after(() => rmSync(dir, { recursive: true, force: true }));
  writeFileSync(join(dir, 'words.js'), '\n\nconst n = text.match(/\\w+/g).length;\n');
  const result = run('scan', dir);
  assert.equal(result.status, 1);
  assert.match(result.stdout, /words\.js:\d+ {2}word-count: .*\[js-word-class\]/);
});

test('verify: a named proof that cannot run is exit code 1, docs match', () => {
  const result = run('verify', 'lunr-empty', '--modules', fileURLToPath(new URL('.', import.meta.url)));
  assert.equal(result.status, 1);
  assert.match(result.stdout, /not run +lunr-empty.*not found/);
  assert.equal(run('docs').status, 0);
});
