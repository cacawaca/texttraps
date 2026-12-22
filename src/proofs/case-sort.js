export default [
  {
    id: 'sql-lower', topic: 'SQL',
    claim: 'SQLite `lower()`, `upper()`, `LIKE` and `COLLATE NOCASE` change only A-Z. A search that ignores case works in English tests and finds nothing in Russian or Greek.',
    wrong: { lang: 'py', code: "import sqlite3\ndb = sqlite3.connect(':memory:')", expr: "db.execute(\"SELECT lower('МОСКВА'), 'МОСКВА' LIKE 'москва', 'É' = 'é' COLLATE NOCASE, 'MOSCOW' LIKE 'moscow'\").fetchone()", gives: ['МОСКВА', 0, 0, 1] },
    right: { lang: 'py', code: "import sqlite3\ndb = sqlite3.connect(':memory:')\ndb.create_function('fold', 1, lambda s: s and s.casefold(), deterministic=True)", expr: "db.execute(\"SELECT fold('МОСКВА') LIKE fold('%оскв%')\").fetchone()", gives: [1], note: 'For large tables store the folded text in its own column and index it. Other databases: it depends on the collation, so test it with a non-ASCII word. PostgreSQL with the `C` locale and MySQL with a `_bin` collation were not tested here.' },
  },
  {
    id: 'sql-unique-nocase', topic: 'SQL',
    claim: 'A `UNIQUE COLLATE NOCASE` column in SQLite still accepts the same non-ASCII name twice.',
    wrong: { lang: 'py', code: "import sqlite3\ndb = sqlite3.connect(':memory:')\ndb.execute('CREATE TABLE users (name TEXT UNIQUE COLLATE NOCASE)')\ndb.executemany('INSERT INTO users VALUES (?)', [('Иван',), ('ИВАН',)])", expr: "db.execute('SELECT count(*) FROM users').fetchone()[0]", gives: 2 },
    right: { lang: 'py', code: "import sqlite3, unicodedata\nkey = lambda name: unicodedata.normalize('NFC', name).casefold()\ndb = sqlite3.connect(':memory:')\ndb.execute('CREATE TABLE users (name TEXT, name_key TEXT UNIQUE)')\ndb.executemany('INSERT OR IGNORE INTO users VALUES (?, ?)', [(n, key(n)) for n in ('Иван', 'ИВАН')])", expr: "db.execute('SELECT count(*) FROM users').fetchone()[0]", gives: 1 },
  },
  {
    id: 'sql-order', topic: 'SQL',
    claim: 'SQLite `ORDER BY` sorts by code point: capitals first, `ё` after `я`, `Ä` after `z`.',
    wrong: { lang: 'py', code: "import sqlite3\ndb = sqlite3.connect(':memory:')\ndb.execute('CREATE TABLE t (name TEXT)')\ndb.executemany('INSERT INTO t VALUES (?)', [('яма',), ('ёж',), ('Ель',), ('жук',)])", expr: "[r[0] for r in db.execute('SELECT name FROM t ORDER BY name COLLATE NOCASE')]", gives: ['Ель', 'жук', 'яма', 'ёж'] },
    right: { lang: 'js', expr: "['яма', 'ёж', 'Ель', 'жук'].sort(new Intl.Collator('ru').compare)", gives: ['ёж', 'Ель', 'жук', 'яма'], note: 'Sort in the program, or register a collation (`create_collation`). With `LIMIT` in the query a sort in the program is too late.' },
  },
  {
    id: 'js-sort', topic: 'Sorting',
    claim: '`sort()` compares code units: `ё` comes after `я` and `Ä` after `z`.',
    wrong: { lang: 'js', expr: "[['я', 'ё', 'а'].sort(), ['zebra', 'Äpfel', 'apple'].sort()]", gives: [['а', 'я', 'ё'], ['apple', 'zebra', 'Äpfel']] },
    right: { lang: 'js', expr: "[['я', 'ё', 'а'].sort(new Intl.Collator('ru').compare), ['zebra', 'Äpfel', 'apple'].sort(new Intl.Collator('de').compare)]", gives: [['а', 'ё', 'я'], ['Äpfel', 'apple', 'zebra']], note: 'For keys and ids that only need a stable order, plain `sort()` is right: it does not depend on the machine.' },
  },
  {
    id: 'collator-locale', topic: 'Sorting',
    claim: '`localeCompare` without a language uses the one of the machine. The order on your PC, on the server and in CI can differ.',
    wrong: { lang: 'js', expr: "['sv', 'de'].map((machine) => ['z', 'ä'].sort((a, b) => a.localeCompare(b, machine)).join(''))", gives: ['zä', 'äz'] },
    right: { lang: 'js', code: "const { compare } = new Intl.Collator(userLanguage);", before: "const userLanguage = 'sv';", expr: "['z', 'ä'].sort(compare)", gives: ['z', 'ä'], note: 'Name the language: the one of the user for lists on screen, a fixed one for snapshots and tests.' },
  },
  {
    id: 'py-sort', topic: 'Sorting', pip: ['pyuca'],
    claim: 'Python `sorted()` and `list.sort()` sort by code point as well, and pandas does the same.',
    wrong: { lang: 'py', expr: "[sorted(['я', 'ё', 'а']), sorted(['zebra', 'Äpfel', 'apple'], key=str.lower)]", gives: [['а', 'я', 'ё'], ['apple', 'zebra', 'Äpfel']] },
    right: { lang: 'py', code: 'from pyuca import Collator', expr: "[sorted(['я', 'ё', 'а'], key=Collator().sort_key), sorted(['zebra', 'Äpfel', 'apple'], key=Collator().sort_key)]", gives: [['а', 'ё', 'я'], ['Äpfel', 'apple', 'zebra']], note: 'pyuca has one order for all languages. For Swedish and others with their own rules use PyICU. `locale.strxfrm` depends on what is installed on the machine.' },
  },
  {
    id: 'turkish-i-code', topic: 'Upper and lower case',
    claim: 'With Turkish rules `I` becomes `ı`. Keys, commands and file extensions no longer match when they are lowered with the language of the user.',
    wrong: { lang: 'js', expr: "'TITLE'.toLocaleLowerCase('tr') === 'title'", gives: false },
    right: { lang: 'js', expr: "'TITLE'.toLowerCase() === 'title'", gives: true, note: 'For code use `toLowerCase()`. In JavaScript only the `Locale` variants change with the language. Java `toLowerCase()` and .NET `ToLower()` use the machine language by default; not tested here.' },
  },
  {
    id: 'turkish-i-text', topic: 'Upper and lower case',
    claim: 'Without Turkish rules, Turkish text comes out wrong: `I` should become `ı`, and `İ` turns into two characters.',
    wrong: { lang: 'py', expr: "['IĞDIR'.lower(), len('İ'.lower())]", gives: ['iğdir', 2] },
    right: { lang: 'js', expr: "['IĞDIR'.toLocaleLowerCase('tr'), 'İ'.toLocaleLowerCase('tr').length]", gives: ['ığdır', 1], note: 'In Python: `text.replace("İ", "i").replace("I", "ı").lower()`.' },
  },
  {
    id: 'index-after-lower', topic: 'Upper and lower case',
    claim: 'Lowering can change the length. A position found in the lowered copy then points to the wrong place in the original, so highlights and cuts shift.',
    wrong: { lang: 'js', code: "const text = 'İstanbul kart';\nconst at = text.toLowerCase().indexOf('kart');", expr: 'text.slice(at, at + 4)', gives: 'art' },
    right: { lang: 'js', code: "const text = 'İstanbul kart';\nconst at = text.search(/kart/iu);", expr: 'text.slice(at, at + 4)', gives: 'kart' },
  },
  {
    id: 'compare-lower', topic: 'Upper and lower case',
    claim: '`lower()` is not enough to compare without case: German `ß` against `SS`, and the two Greek small sigmas.',
    wrong: { lang: 'py', expr: "['STRASSE'.lower() == 'straße'.lower(), 'ΟΔΟΣ'.lower() == 'οδοσ'.lower()]", gives: [false, false] },
    right: { lang: 'py', expr: "['STRASSE'.casefold() == 'straße'.casefold(), 'ΟΔΟΣ'.casefold() == 'οδοσ'.casefold()]", gives: [true, true], note: 'JavaScript has no casefold: `a.toUpperCase().toLowerCase()` on both sides handles `ß`, and `Intl.Collator` with `sensitivity: "accent"` compares without case.' },
  },
  {
    id: 'js-title-case', topic: 'Upper and lower case',
    claim: 'Title case with `/\\b\\w/g` makes a capital after every accented letter, and changes nothing in Russian or Greek.',
    wrong: { lang: 'js', expr: "['élan vital', 'привет мир', \"don't stop\"].map((text) => text.replace(/\\b\\w/g, (c) => c.toUpperCase()))", gives: ['éLan Vital', 'привет мир', "Don'T Stop"] },
    right: { lang: 'js', expr: "['élan vital', 'привет мир', \"don't stop\"].map((text) => text.replace(/(?<![\\p{L}\\p{M}\\p{N}'’])\\p{L}/gu, (c) => c.toUpperCase()))", gives: ['Élan Vital', 'Привет Мир', "Don't Stop"], note: 'Most languages do not capitalise every word in a title. If it is only decoration, leave the text as it was written.' },
  },
  {
    id: 'py-title-case', topic: 'Upper and lower case',
    claim: 'Python `str.title()` starts a new word after an apostrophe, also in names and in other languages.',
    wrong: { lang: 'py', expr: "[\"don't stop\".title(), \"l'été d'anna\".title(), \"сім'я\".title()]", gives: ["Don'T Stop", "L'Été D'Anna", "Сім'Я"] },
    right: { lang: 'py', code: 'import string', expr: "[string.capwords(\"don't stop\"), string.capwords(\"сім'я\")]", gives: ["Don't Stop", "Сім'я"], note: '`capwords` also lowers the rest of each word and joins with one space.' },
  },
];
