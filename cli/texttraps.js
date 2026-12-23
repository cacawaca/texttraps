#!/usr/bin/env node
import { readFileSync, writeFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { findRuntime, groups, proofs, renderGroup, renderStep, rules, scan, stepsOf, verify, versionsOf } from '../src/index.js';

const USAGE = `texttraps - code that silently fails on non-English text, with proofs

Usage:
  texttraps scan <file or folder>...   find the few traps that can be recognised in JS, TS and Python code
  texttraps list [words]               all traps, filtered by words
  texttraps show <name>...             one trap: the wrong code, what it gives, the code to use
  texttraps verify [names]             run the proofs here and print a table
  texttraps docs [--write]             check the reference files against the proofs, or rewrite them

Options:
  --tests             scan: also look into test files and folders
  --skip <rule>       scan: leave out a rule, can be repeated
  --modules <folder>  verify: a node_modules folder with the npm packages for proofs (default ./node_modules)
  --python <file>     verify: the Python to use, for example the one of a virtual environment
  --jobs <n>          verify: proofs at the same time (default 3)
  --record            verify: save versions and results in src/tested.json (for contributors)
  --json              data output (scan, list, verify)
  --version, --help

Scan rules: ${rules.map((rule) => rule.id).join(', ').replace(/(.{60,90}), /g, '$1,\n  ')}
Ignore a line with a comment "texttraps: ignore" on it or above it, a file with "texttraps: ignore-file" in its first 10 lines.

Proofs run in new temporary folders and use the network only on 127.0.0.1. Nothing is installed: a missing package means "not run".

Exit codes: 0 ok, 1 something found, a proof failed, a named proof could not run, or files are out of date, 2 bad usage.
`;

const testedFile = new URL('../src/tested.json', import.meta.url);
const json = (value) => console.log(JSON.stringify(value, null, 2));
const plain = (text) => text.replaceAll('`', '');
const usageError = (message) => Object.assign(new Error(message), { usage: true });

/** Proofs by name; all of them when no name is given. */
function select(names) {
  const unknown = names.find((name) => !proofs.some((proof) => proof.id === name));
  if (unknown) throw usageError(`Unknown name: ${unknown}. See texttraps list.`);
  return names.length ? proofs.filter((proof) => names.includes(proof.id)) : proofs;
}

function runList(words, asJson) {
  const found = proofs.filter((proof) => words.every((word) => JSON.stringify([proof.id, proof.topic, proof.group, proof.claim]).toLowerCase().includes(word.toLowerCase())));
  if (asJson) json(found.map(({ id, group, topic, claim }) => ({ id, group, topic, claim })));
  else if (!found.length) console.log('Nothing matches.');
  else for (const { id, claim } of found) console.log(`${id.padEnd(23)} ${plain(claim)}`);
  return 0;
}

function runShow(names) {
  if (!names.length) throw usageError('Name a trap. See texttraps list.');
  for (const proof of select(names)) {
    console.log(`${proof.id}\n${plain(proof.claim)}\n`);
    for (const step of stepsOf(proof)) {
      console.log(`${step.as === 'wrong' ? 'Wrong' : 'Use'} (${step.lang === 'js' ? 'JavaScript' : 'Python'}):\n${renderStep(step).replace(/^/gm, '    ')}`);
      if (step.note) console.log(`  ${plain(step.note)}`);
      console.log('');
    }
  }
  return 0;
}

function printFailure({ id, steps }) {
  console.log(`\n${id}`);
  for (const step of steps.filter((s) => !s.pass)) {
    console.log(`  The ${step.as} code did not behave as described: ${step.expr}\n  expected: ${JSON.stringify(step.expected)}\n  got:      ${step.value === undefined ? `exit code ${step.code}` : JSON.stringify(step.value)}`);
    if (step.err.trim()) console.log(`  stderr:   ${step.err.trim().split('\n').slice(-5).join('\n            ')}`);
  }
}

async function runVerify(names, { jobs, json: asJson, record, python, modules }) {
  const count = Number(jobs);
  if (!Number.isInteger(count) || count < 1) throw usageError('--jobs must be a whole number above 0.');
  if (record && names.length) throw usageError('--record needs all proofs.');
  const chosen = select(names);
  const runtime = findRuntime({ python, modules });
  const print = ({ id, status, reason }) => console.log(`${status.padEnd(8)} ${id.padEnd(23)} ${reason ?? plain(proofs.find((proof) => proof.id === id).claim).slice(0, 90)}`);
  const results = await verify(chosen, { runtime, jobs: count, onResult: asJson ? undefined : print });
  const failed = results.filter((result) => result.status === 'FAIL');
  const notRun = results.filter((result) => result.status === 'not run');
  if (record) writeFileSync(testedFile, `${JSON.stringify({ date: new Date().toISOString().slice(0, 10), versions: versionsOf(runtime), results: results.map(({ id, status, reason, packages }) => ({ id, status, reason, packages })) }, null, 2)}\n`);
  if (asJson) json({ versions: versionsOf(runtime), results });
  else {
    failed.forEach(printFailure);
    console.log(`\n${results.length - failed.length - notRun.length} proved, ${failed.length} failed, ${notRun.length} not run`);
    const missing = (kind) => [...new Set(chosen.flatMap((proof) => proof[kind] ?? []))].filter((name) => !runtime[kind](name));
    if (missing('npm').length) console.log(`For more: npm install ${missing('npm').join(' ')}   (in any folder, then --modules <folder>/node_modules)`);
    if (runtime.python && missing('pip').length) console.log(`For more: pip install ${missing('pip').join(' ')}   (in a virtual environment, then --python <its python>)`);
  }
  return failed.length || (names.length && notRun.length) ? 1 : 0;
}

function runScan(targets, { json: asJson, tests, skip = [] }) {
  if (!targets.length) throw usageError('Name a file or folder to scan.');
  const unknown = skip.find((id) => !rules.some((rule) => rule.id === id));
  if (unknown) throw usageError(`Unknown rule: ${unknown}`);
  const result = scan(targets, { tests, skip });
  if (asJson) json(result);
  else {
    for (const { file, line, rule, trap, message, text } of result.findings) console.log(`${file}:${line}  ${rule}: ${message} [${trap}]\n    ${text.slice(0, 160)}`);
    console.log(`${result.findings.length ? '\n' : ''}${result.findings.length} found in ${result.files} file${result.files === 1 ? '' : 's'}.${result.findings.length ? ' The fix: texttraps show <name in brackets>. Is the text always ASCII? Then ignore it.' : ' Most traps cannot be found by a scan, see texttraps list.'}`);
  }
  return result.findings.length ? 1 : 0;
}

function runDocs(write) {
  const tested = JSON.parse(readFileSync(testedFile, 'utf8'));
  const stale = groups.filter((group) => {
    const file = new URL(`../skills/texttraps/references/${group.id}.md`, import.meta.url);
    const text = renderGroup(group, tested);
    let current = '';
    try { current = readFileSync(file, 'utf8').replaceAll('\r\n', '\n'); } catch { /* not written yet */ }
    if (write && current !== text) writeFileSync(file, text);
    return current !== text;
  }).map((group) => `${group.id}.md`);
  console.log(stale.length ? `${write ? 'Rewrote' : 'Out of date'}: ${stale.join(', ')}` : 'Reference files match the proofs.');
  return stale.length && !write ? 1 : 0;
}

async function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      jobs: { type: 'string', default: '3' }, python: { type: 'string' }, modules: { type: 'string' }, skip: { type: 'string', multiple: true }, tests: { type: 'boolean' },
      record: { type: 'boolean' }, write: { type: 'boolean' }, json: { type: 'boolean' }, help: { type: 'boolean', short: 'h' }, version: { type: 'boolean', short: 'v' },
    },
  });
  const [verb, ...rest] = positionals;
  if (values.version) { console.log(JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version); return 0; }
  if (values.help) { process.stdout.write(USAGE); return 0; }
  if (verb === 'scan') return runScan(rest, values);
  if (verb === 'list') return runList(rest, values.json);
  if (verb === 'show') return runShow(rest);
  if (verb === 'verify') return runVerify(rest, values);
  if (verb === 'docs' && !rest.length) return runDocs(values.write);
  process.stderr.write(USAGE);
  return 2;
}

try {
  process.exitCode = await main();
} catch (error) {
  const known = error.usage || error.syscall; // a wrong name or a file that cannot be read
  if (error.code?.startsWith('ERR_PARSE_ARGS')) console.error(`${error.message}\n\n${USAGE}`);
  else console.error(known ? error.message : error);
  process.exitCode = 2;
}
