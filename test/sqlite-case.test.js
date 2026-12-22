import { test } from 'node:test';
import assert from 'node:assert/strict';
import { scanText } from '../src/rules.js';

const hits = (code) => scanText(code, 'py').filter((h) => h.rule === 'sqlite-case').length;

test('sqlite-case finds SQL written in either case', () => {
  assert.equal(hits('import sqlite3\ndb.execute("SELECT * FROM u WHERE LOWER(name) = LOWER(?)", (q,))'), 1);
  assert.equal(hits('import sqlite3\ndb.execute("select * from u where lower(name) = lower(?)", (q,))'), 1);
  assert.equal(hits('import sqlite3\ndb.execute("select * from u where name = ? collate nocase", (q,))'), 1);
});

test('sqlite-case leaves Python code and other databases alone', () => {
  assert.equal(hits('import sqlite3\nif name.lower() == query.lower(): pass'), 0);
  assert.equal(hits('import sqlite3\nkey = str.lower(name)'), 0);
  assert.equal(hits('import psycopg\ndb.execute("select * from u where lower(name) = lower(%s)", (q,))'), 0);
});
