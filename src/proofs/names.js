export default [
  {
    id: 'slug-empty', topic: 'Slugs and ids',
    claim: 'The usual slug code returns an empty string for a title in Russian, Hindi, Chinese or Arabic. All such pages get the same address, or the insert fails on a unique column.',
    wrong: { lang: 'js', code: "const slug = (title) => title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');", expr: "['Привет, мир!', '東京', 'Crème brûlée'].map(slug)", gives: ['', '', 'cr-me-br-l-e'] },
    right: { lang: 'js', code: "const slug = (title) => title.normalize('NFC').toLowerCase().replace(/[^\\p{L}\\p{M}\\p{N}]+/gu, '-').replace(/^-+|-+$/g, '');", expr: "['Привет, мир!', '東京', 'हिन्दी में', 'Crème brûlée', '👍'].map(slug)", gives: ['привет-мир', '東京', 'हिन्दी-में', 'crème-brûlée', ''], note: 'A title of only emoji still gives an empty string: fall back to an id. Browsers show such addresses readably. If you need ASCII, see slug-packages.' },
  },
  {
    id: 'slug-w', topic: 'Slugs and ids',
    claim: 'The variant with `[^\\w\\s-]` fails in the same way in JavaScript. In Python it keeps Russian and damages Hindi.',
    wrong: [
      { lang: 'js', expr: "'Привет мир'.toLowerCase().replace(/[^\\w\\s-]/g, '').trim().replace(/\\s+/g, '-')", gives: '' },
      { lang: 'py', code: 'import re', expr: "[re.sub(r'[^\\w\\s-]', '', t.lower()).strip().replace(' ', '-') for t in ('Привет мир', 'हिन्दी में')]", gives: ['привет-мир', 'हनद-म'] },
    ],
    right: { lang: 'py', code: "import unicodedata\ndef slug(title):\n    keep = lambda c: unicodedata.category(c)[0] in 'LMN'\n    return '-'.join(''.join(c if keep(c) else ' ' for c in unicodedata.normalize('NFC', title).lower()).split())", expr: "[slug(t) for t in ('Привет, мир!', 'हिन्दी में')]", gives: ['привет-мир', 'हिन्दी-में'] },
  },
  {
    id: 'slug-packages', topic: 'Slugs and ids', npm: ['slugify', 'github-slugger'],
    claim: 'The npm package `slugify` transliterates Russian and returns an empty string for Hindi, Chinese and Hebrew.',
    wrong: { lang: 'js', code: "const slugify = require('slugify');", expr: "['Привет', 'हिन्दी', '東京', 'שלום'].map((title) => slugify(title, { lower: true }))", gives: ['privet', '', '', ''] },
    right: { lang: 'js', code: "const { slug } = require('github-slugger');", expr: "['Привет, мир', 'हिन्दी में', '東京'].map((title) => slug(title))", gives: ['привет-мир', 'हिन्दी-में', '東京'], note: 'For ASCII slugs in Python `python-slugify` covers these scripts. In every case handle the empty result.' },
  },
  {
    id: 'django-slugify', topic: 'Slugs and ids', pip: ['django'],
    claim: 'Django `slugify` returns an empty string for Russian by default, and with `allow_unicode=True` it damages Hindi.',
    wrong: { lang: 'py', code: 'from django.utils.text import slugify', expr: "[slugify('Привет, мир'), slugify('हिन्दी में', allow_unicode=True)]", gives: ['', 'हनद-म'] },
    right: { lang: 'py', code: 'from django.utils.text import slugify', expr: "slugify('Привет, мир', allow_unicode=True)", gives: 'привет-мир', note: 'The field needs `SlugField(allow_unicode=True)` and the route a converter that accepts these letters. For Hindi write your own, see slug-w.' },
  },
  {
    id: 'ascii-ignore', topic: 'Slugs and ids',
    claim: '`normalize("NFKD").encode("ascii", "ignore")` is offered as "remove accents". It deletes every text that is not Latin.',
    wrong: { lang: 'py', code: 'import unicodedata', expr: "[unicodedata.normalize('NFKD', t).encode('ascii', 'ignore').decode() for t in ('Café', 'Москва', 'Łódź')]", gives: ['Cafe', '', 'odz'] },
    right: { lang: 'py', code: 'import unicodedata\ndef plain(text):\n    out = []\n    for c in unicodedata.normalize("NFD", text):\n        if not (unicodedata.combining(c) and out and out[-1].isascii()): out.append(c)\n    return unicodedata.normalize("NFC", "".join(out))', expr: "[plain(t) for t in ('Café', 'Москва', 'мой')]", gives: ['Cafe', 'Москва', 'мой'], note: 'If you really need ASCII, transliterate with a package such as `Unidecode` or `anyascii`.' },
  },
  {
    id: 'strip-non-ascii', topic: 'Slugs and ids',
    claim: '"Clean the text" with `/[^\\x20-\\x7E]/g` removes control characters, and with them every letter outside English.',
    wrong: { lang: 'js', expr: "['Hello\\u0007', 'Привет, José'].map((text) => text.replace(/[^\\x20-\\x7E]/g, ''))", gives: ['Hello', ', Jos'] },
    right: { lang: 'js', expr: "['Hello\\u0007', 'Привет, José'].map((text) => text.replace(/[^\\P{Cc}\\n\\t]/gu, ''))", gives: ['Hello', 'Привет, José'], note: '`\\p{Cc}` are the control characters; this keeps line breaks and tabs.' },
  },
  {
    id: 'secure-filename', topic: 'Uploaded files', pip: ['werkzeug'],
    claim: 'Flask and Werkzeug `secure_filename` turns `отчёт.pdf` into `pdf`, without an extension. Uploads of one type, named only in Russian or Chinese letters, overwrite each other.',
    wrong: { lang: 'py', code: 'from werkzeug.utils import secure_filename', expr: "[secure_filename(n) for n in ('отчёт.pdf', '报告.pdf', 'отчёт')]", gives: ['pdf', 'pdf', ''] },
    right: { lang: 'py', code: "import re, uuid\nfrom pathlib import PurePath\ndef stored_name(name):\n    suffix = PurePath(name).suffix.lower()\n    return uuid.uuid4().hex + (suffix if re.fullmatch(r'\\.[a-z0-9]{1,8}', suffix) else '')", expr: "[stored_name('отчёт.pdf')[32:], stored_name('x.a/../b')[32:], stored_name('отчёт.pdf') != stored_name('报告.pdf')]", gives: ['.pdf', '', true], note: 'Store under your own name and keep the original in the database for display and download.' },
  },
  {
    id: 'name-validation', topic: 'Validation',
    claim: '`^[A-Za-z \'-]+$` rejects most people in the world, starting with José.',
    wrong: { lang: 'js', expr: "['Anna', 'José', 'Иван', 'محمد'].map((name) => /^[A-Za-z '-]+$/.test(name))", gives: [true, false, false, false] },
    right: { lang: 'js', code: "const validName = (name) => name.trim().length > 0 && !/[\\p{Cc}<>]/u.test(name);", expr: "['Anna', 'José', 'Иван', 'محمد', 'X Æ A-12', '  '].map(validName)", gives: [true, true, true, true, true, false], note: 'Do not check letters of a name at all: limit the length and escape on output. If you must, `/^[\\p{L}\\p{M} .’\'-]+$/u`.' },
  },
  {
    id: 'isalpha-hindi', topic: 'Validation',
    claim: 'Python `isalpha()` and `isalnum()` are false for ordinary Hindi, Tamil and Thai words, because vowel signs are not letters.',
    wrong: { lang: 'py', expr: "[t.isalpha() for t in ('Иван', 'José', 'हिन्दी', 'தமிழ்')]", gives: [true, true, false, false] },
    right: { lang: 'py', code: "import unicodedata\nis_word = lambda text: bool(text) and all(unicodedata.category(c)[0] in 'LM' for c in text)", expr: "[is_word(t) for t in ('Иван', 'हिन्दी', 'தமிழ்', 'a1')]", gives: [true, true, true, false] },
  },
  {
    id: 'email-ascii', topic: 'Validation',
    claim: 'The common e-mail pattern rejects valid addresses with letters outside ASCII, in the domain or before the `@`.',
    wrong: { lang: 'js', expr: "['ivan@example.com', 'ivan@пример.рф', 'josé@example.com'].map((mail) => /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\\.[a-zA-Z]{2,}$/.test(mail))", gives: [true, false, false] },
    right: { lang: 'js', expr: "['ivan@example.com', 'ivan@пример.рф', 'josé@example.com', 'no at', 'a@b'].map((mail) => /^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(mail))", gives: [true, true, true, false, false], note: 'Then send a confirmation letter. Your mail provider must support SMTPUTF8 for letters before the `@`.' },
  },
  {
    id: 'nfc-nfd', topic: 'Equal text, different bytes',
    claim: 'The same text has two spellings in Unicode: `й` as one character, or as `и` with a mark. They look equal and compare as different, so keys, passwords, duplicates and search fail. macOS file names and some PDFs give the second form.',
    wrong: { lang: 'js', code: "const typed = 'й', fromFile = 'и\\u0306';", expr: '[typed === fromFile, new Set([typed, fromFile]).size]', gives: [false, 2] },
    right: { lang: 'js', code: "const typed = 'й', fromFile = 'и\\u0306';", expr: "typed.normalize('NFC') === fromFile.normalize('NFC')", gives: true, note: 'Normalize once, where text comes in. Python: `unicodedata.normalize("NFC", text)`. Leave NFKC for search keys: it also changes `²` to `2`.' },
  },
  {
    id: 'nfd-file-names', topic: 'Equal text, different bytes', when: () => process.platform === 'darwin' && 'macOS treats both forms as the same file',
    claim: 'A file that came from a Mac (zip, git, sync) can have a decomposed name. On Windows and Linux the name you type does not find it.',
    wrong: { lang: 'js', before: "import { existsSync, readdirSync, writeFileSync } from 'node:fs';\nwriteFileSync('и\\u0306.txt', 'x');", expr: "existsSync('й.txt')", gives: false },
    right: { lang: 'js', before: "import { existsSync, readdirSync, writeFileSync } from 'node:fs';\nwriteFileSync('и\\u0306.txt', 'x');", code: "const same = (a, b) => a.normalize('NFC') === b.normalize('NFC');", expr: "existsSync(readdirSync('.').find((name) => same(name, 'й.txt')))", gives: true },
  },
  {
    id: 'zero-width', topic: 'Equal text, different bytes',
    claim: '`trim()` does not remove zero-width spaces, and `\\S` accepts them. An address copied from a web page passes the check and matches no user.',
    wrong: { lang: 'js', code: "const pasted = 'me@example.com\\u200B';", expr: "[/^\\S+@\\S+$/.test(pasted), pasted.trim() === 'me@example.com']", gives: [true, false] },
    right: { lang: 'js', code: "const pasted = 'me@example.com\\u200B';", expr: "pasted.replace(/[\\u200B\\u2060\\uFEFF]/g, '').trim() === 'me@example.com'", gives: true, note: 'Do not remove all of `\\p{Cf}` from ordinary text: Persian and Hindi need U+200C and U+200D, and so do emoji.' },
  },
];
