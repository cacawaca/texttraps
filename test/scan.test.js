import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { rules, scan, scanText } from '../src/index.js';

const found = (text, lang = 'js') => scanText(text, lang).map((finding) => finding.rule);

/** For every rule: code that must be reported, and code that looks similar and is right. */
const CASES = {
  slug: {
    yes: [["const slug = title.toLowerCase().replace(/[^a-z0-9]+/g, '-');"], ["function slugify(s) {\n  return s\n    .replace(/[^\\w\\s-]/g, '');\n}"], ["slug = re.sub(r'[^a-z0-9]+', '-', title.lower())", 'py']],
    no: [["const key = tool.replace(/[^a-z0-9]+/g, '_');"], ["const slug = title.replace(/[^\\p{L}\\p{N}]+/gu, '-');"], ["const slug = unidecode(title).replace(/[^a-z0-9]+/g, '-');"], ["const title = price.replace(/[^0-9]/g, '');"],
      ["slug = re.sub(r'[^\\w\\s-]', '', title)", 'py'], ["const slug = title.replace(/[^а-яa-z0-9]+/g, '-');"]],
  },
  'word-count': { yes: [['const n = text.match(/\\b\\w+\\b/g).length;'], ['text.split(/\\W+/)']], no: [['text.match(/\\w+=\\w+/g)'], ['const parts = path.match(/\\w+/g);'], ["re.findall(r'\\w+', text)", 'py'], ['text.match(/[\\p{L}\\p{M}]+/gu)']] },
  'title-case': { yes: [['s.replace(/\\b\\w/g, (c) => c.toUpperCase())'], ['s.replace(/\\b[a-z]/g, (c) => {\n  return c.toUpperCase();\n})']], no: [["s.replace(/\\b\\w/g, '*')"], ["id.replace(/_/g, ' ').replace(/\\b\\w/g, (c) => c.toUpperCase())"], ['s.replace(/_\\w/g, (c) => c.toUpperCase())']] },
  'ascii-only': {
    yes: [["s.replace(/[^\\x20-\\x7E]/g, '')"], ["s.encode('ascii', 'ignore')", 'py'], ["s.encode('ASCII', errors='ignore')", 'py'], ["re.sub(r'[^\\x00-\\x7F]+', ' ', s)", 'py']],
    no: [['/[^\\x00-\\x7F]/.test(s)'], ["s.replace(/[^\\x00-\\x7F]/g, (c) => escape(c))"], ["s.encode('ascii', 'xmlcharrefreplace')", 'py'], ["`filename=\"${n.replace(/[^\\x20-\\x7E]/g, '_')}\"; filename*=UTF-8''${encoded}`"]],
  },
  'name-check': { yes: [["const nameRegex = /^[A-Za-z\\s'-]+$/;"], ["re.match(r'^[a-zA-Z ]{2,50}$', name)", 'py']], no: [['/^[a-zA-Z0-9 ]+$/'], ['/^[a-z-]+$/'], ["/^[\\p{L} '-]+$/u"]] },
  'atob-text': { yes: [["JSON.parse(atob(token.split('.')[1]))"], ['JSON.parse(window.atob(part))']], no: [['const bytes = atob(data);'], ['JSON.parse(decodeURIComponent(escape(atob(part))))']] },
  'chunk-text': {
    yes: [["res.on('data', (chunk) => (body += chunk));"], ["child.stdout.on('data', function (d) {\n  out += d.toString();\n});"]],
    no: [["res.on('data', (chunk) => chunks.push(chunk));"], ["res.setEncoding('utf8');\nres.on('data', (chunk) => (body += chunk));"], ["res.on('data', (chunk) => (size += chunk.length));"]],
  },
  'download-name': {
    yes: [["res.setHeader('Content-Disposition', `attachment; filename=\"${file.name}\"`);"], ["headers = {'Content-Disposition': f'attachment; filename={filename}'}", 'py']],
    no: [["res.setHeader('Content-Disposition', 'attachment; filename=\"report.pdf\"');"], ["const file = `backup-${Date.now()}.zip`;\nres.setHeader('Content-Disposition', `attachment; filename=\"${file}\"`);"], ["`attachment; filename=\"${plain}\"; filename*=UTF-8''${encoded}`"]],
  },
  'secure-filename': { yes: [['from werkzeug.utils import secure_filename\nname = secure_filename(file.filename)', 'py']], no: [['def secure_filename(name): pass', 'py'], ['from .files import secure_filename\nname = secure_filename(x)', 'py']] },
  'file-url-path': { yes: [["readFileSync(new URL('./a.txt', import.meta.url).pathname)"]], no: [["readFileSync(new URL('./a.txt', import.meta.url))"], ['new URL(request.url).pathname'], ["decodeURIComponent(new URL('.', import.meta.url).pathname)"]] },
  'sentence-split': { yes: [['text.split(/(?<=[.!?])\\s+/)'], ["re.split(r'(?<=[.!?])\\s+', text)", 'py']], no: [['text.split(/(?<=[.!?。])\\s*/)'], ["version.split('.')"]] },
  rouge: { yes: [["from rouge_score import rouge_scorer\nscorer = rouge_scorer.RougeScorer(['rouge1'])", 'py']], no: [["from rouge_score import rouge_scorer\nscorer = rouge_scorer.RougeScorer(['rouge1'], tokenizer=Words())", 'py'], ['class RougeScorer(Metric): pass  # rouge_score', 'py']] },
  'sqlite-case': { yes: [['import sqlite3\ndb.execute("SELECT * FROM t WHERE LOWER(name) LIKE ?")', 'py']], no: [['import psycopg\ndb.execute("SELECT * FROM t WHERE LOWER(name) LIKE ?")', 'py'], ['import sqlite3\nif a.lower() == b: pass', 'py']] },
};

for (const { id } of rules) {
  test(`${id}: reports the trap and leaves similar code alone`, () => {
    for (const [code, lang] of CASES[id].yes) assert.ok(found(code, lang).includes(id), `missed: ${code}`);
    for (const [code, lang] of CASES[id].no) assert.ok(!found(code, lang).includes(id), `false alarm: ${code}`);
  });
}

test('comments and ignore marks', () => {
  const line = "const slug = title.replace(/[^a-z0-9]+/g, '-');";
  assert.deepEqual(found(`// ${line}`), []);
  assert.deepEqual(found(`${line} // texttraps: ignore`), []);
  assert.deepEqual(found(`// texttraps: ignore\n${line}\n${line}`), ['slug']);
  assert.deepEqual(found(`// texttraps: ignore-file\n\n${line}`), []);
});

test('folders: skips dependencies and tests, reports line and path, --skip works', () => {
  const dir = mkdtempSync(join(tmpdir(), 'texttraps-test-'));
  after(() => rmSync(dir, { recursive: true, force: true }));
  const code = "\uFEFFconst a = 1;\r\nconst slug = title.replace(/[^a-z0-9]+/g, '-');\r\n";
  for (const path of ['src', 'node_modules/x', 'test']) { mkdirSync(join(dir, path), { recursive: true }); writeFileSync(join(dir, path, 'имя.js'), code); }
  writeFileSync(join(dir, 'src', 'a.test.js'), code);
  const { files, findings } = scan([dir]);
  assert.equal(files, 1);
  assert.deepEqual(findings.map(({ line, file }) => [line, file.endsWith('src/имя.js')]), [[2, true]]);
  assert.equal(scan([dir], { tests: true }).findings.length, 3);
  assert.equal(scan([dir], { skip: ['slug'] }).findings.length, 0);
});

test('a long file is scanned in linear time', () => {
  const text = `import sqlite3\nfrom werkzeug.utils import x\n${'row = db.get(name)  # secure\n'.repeat(60_000)}`;
  const start = performance.now();
  scanText(text, 'py');
  assert.ok(performance.now() - start < 3000);
});
