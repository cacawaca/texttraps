import { readFileSync, readdirSync, statSync } from 'node:fs';
import { basename, extname, join, relative } from 'node:path';
import { languageOf, scanText } from './rules.js';

const SKIP_DIRS = new Set(['node_modules', '.git', 'dist', 'build', 'coverage', 'vendor', 'out', 'venv', 'env', 'site-packages', '__pycache__']);
const TEST_DIR = /^(?:tests?|__tests__|e2e|fixtures?|__mocks__)$/i;
const TEST_FILE = /[.-](?:test|spec|stories)\.\w+$|^test_.*\.py$|_test\.py$|^conftest\.py$/i;
const MAX_BYTES = 1_000_000;

function* walk(dir, options) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) {
      if (!SKIP_DIRS.has(entry.name) && !entry.name.startsWith('.') && (options.tests || !TEST_DIR.test(entry.name))) yield* walk(path, options);
    } else if (entry.isFile() && languageOf(extname(entry.name).toLowerCase()) && !/\.min\.|\.bundle\.|\.d\.ts$/.test(entry.name) && (options.tests || !TEST_FILE.test(entry.name))) yield path;
  }
}

/** Scans files and folders. Test files are skipped inside folders unless `tests` is set. */
export function scan(targets, { tests = false, skip = [] } = {}) {
  const findings = [];
  let files = 0;
  for (const target of targets) {
    const isFolder = statSync(target).isDirectory();
    for (const path of isFolder ? walk(target, { tests }) : [target]) {
      if (statSync(path).size > MAX_BYTES) continue;
      files++;
      const name = (isFolder ? join(target, relative(target, path)) : path).replaceAll('\\', '/');
      const found = scanText(readFileSync(path, 'utf8'), languageOf(extname(basename(path)).toLowerCase()));
      findings.push(...found.filter(({ rule }) => !skip.includes(rule)).map((finding) => ({ file: name, ...finding })));
    }
  }
  return { files, findings };
}
