import { spawn, spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

/** Environment for proofs: always UTF-8, the same language and time zone everywhere, and only the npm folder that was named. */
export const proofEnv = (modules) => ({
  ...Object.fromEntries(Object.entries(process.env).filter(([name]) => !/^(NODE_OPTIONS|NODE_PATH|NODE_TEST_CONTEXT|PYTHON.*|LC_.*|LANG|LANGUAGE|FORCE_COLOR|TZ)$/i.test(name))),
  PYTHONUTF8: '1', PYTHONDONTWRITEBYTECODE: '1', LC_ALL: 'C.UTF-8', TZ: 'UTC', NODE_NO_WARNINGS: '1', ...(modules && { NODE_PATH: modules }),
});

const PYTHON_FACTS = `import json, platform, sqlite3, unicodedata
from importlib.metadata import distributions
print(json.dumps({"python": platform.python_version(), "sqlite": sqlite3.sqlite_version, "pythonUnicode": unicodedata.unidata_version,
  "packages": {d.metadata["Name"].lower().replace("_", "-"): d.version for d in distributions() if d.metadata["Name"]}}))`;

/** The first Python 3 that answers, with its packages. The Microsoft Store placeholder does not answer. */
function findPython(wanted) {
  // Proofs run in another folder, so a relative path must become absolute; a bare name is looked up on PATH.
  const named = wanted && /[\\/]/.test(wanted) ? resolve(wanted) : wanted;
  for (const [exe, ...args] of named ? [[named]] : [['python3'], ['python'], ['py', '-3']]) {
    const result = spawnSync(exe, [...args, '-'], { input: PYTHON_FACTS, encoding: 'utf8', timeout: 30000, windowsHide: true, env: proofEnv() });
    if (result.status === 0) return { command: [exe, ...args], ...JSON.parse(result.stdout) };
  }
  return null;
}

/** What is available for proofs: Python and its packages, and a folder with npm packages. */
export function findRuntime({ python, modules } = {}) {
  const found = findPython(python);
  if (python && !found) throw Object.assign(new Error(`This is not a working Python 3: ${python}`), { usage: true });
  if (modules && !existsSync(modules)) throw Object.assign(new Error(`No such folder: ${modules}`), { usage: true });
  const folder = resolve(modules ?? 'node_modules');
  const npm = (name) => {
    try { return JSON.parse(readFileSync(join(folder, name, 'package.json'), 'utf8')).version; } catch { return null; }
  };
  return { python: found, pip: (name) => found?.packages[name] ?? null, npm, modules: folder };
}

export const versionsOf = ({ python }) => ({
  node: process.versions.node, icu: process.versions.icu, unicode: process.versions.unicode, python: python?.python ?? null, pythonUnicode: python?.pythonUnicode ?? null, sqlite: python?.sqlite ?? null,
});

/** Runs a script given on standard input and collects what it prints. */
export function runScript(lang, script, { cwd, runtime, timeout = 90000 }) {
  const [exe, ...args] = lang === 'py' ? [...runtime.python.command, '-'] : [process.execPath, '--input-type=module', '-'];
  return new Promise((done, fail) => {
    const child = spawn(exe, args, { cwd, env: proofEnv(runtime.modules), windowsHide: true });
    const text = { stdout: [], stderr: [] };
    const timer = setTimeout(() => child.kill('SIGKILL'), timeout);
    for (const name of ['stdout', 'stderr']) child[name].on('data', (chunk) => text[name].push(chunk));
    child.stdin.on('error', () => {}); // the program may end without reading its input
    child.stdin.end(script);
    child.on('error', (error) => { clearTimeout(timer); fail(error); });
    child.on('close', (code) => { clearTimeout(timer); done({ code, out: Buffer.concat(text.stdout).toString(), err: Buffer.concat(text.stderr).toString() }); });
  });
}
