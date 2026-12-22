export default [
  {
    id: 'plural-forms', topic: 'Plurals',
    claim: '`n === 1 ? "file" : "files"` has two forms. Russian, Ukrainian and Polish need three, Arabic six, and "one" is not only 1.',
    wrong: { lang: 'js', expr: "[1, 2, 5, 21].map((n) => `${n} ${n === 1 ? 'файл' : 'файлы'}`)", gives: ['1 файл', '2 файлы', '5 файлы', '21 файлы'] },
    right: { lang: 'js', code: "const rules = new Intl.PluralRules('ru');\nconst forms = { one: 'файл', few: 'файла', many: 'файлов', other: 'файла' };", expr: "[1, 2, 5, 21, 1.5].map((n) => `${n} ${forms[rules.select(n)]}`)", gives: ['1 файл', '2 файла', '5 файлов', '21 файл', '1.5 файла'] },
  },
  {
    id: 'decimal-comma', topic: 'Numbers',
    claim: '`parseFloat` stops at a comma or a space without an error. Most of Europe and Latin America types a decimal comma.',
    wrong: { lang: 'js', expr: "[parseFloat('1,5'), parseFloat('1 234,56'), parseFloat('1.234,56')]", gives: [1, 1, 1.234] },
    right: { lang: 'js', code: "const parseLocal = (text, lang) => {\n  const decimal = new Intl.NumberFormat(lang).formatToParts(1.5).find((part) => part.type === 'decimal').value;\n  const [whole, fraction = '0', ...more] = text.trim().split(decimal);\n  const digits = whole.replace(/[\\s.,'’]/g, '');\n  return more.length || !/^-?\\d+$/.test(digits) || !/^\\d+$/.test(fraction) ? NaN : Number(`${digits}.${fraction}`);\n};", expr: "[parseLocal('1,5', 'ru'), parseLocal('1 234,56', 'ru'), parseLocal('1.234,56', 'de'), String(parseLocal('abc', 'de'))]", gives: [1.5, 1234.56, 1234.56, 'NaN'], note: 'In Python `babel.numbers.parse_decimal(text, locale="de")`. When you cannot know the language, use `Number()`: it returns NaN, not a wrong number.' },
  },
  {
    id: 'format-then-parse', topic: 'Numbers',
    claim: '`toLocaleString()` is for reading. Text stored or compared in that form changes with the machine and does not parse back.',
    wrong: { lang: 'js', expr: "['en-US', 'de-DE', 'fa-IR'].map((lang) => String(Number((1234.5).toLocaleString(lang))))", gives: ['NaN', 'NaN', 'NaN'] },
    right: { lang: 'js', expr: "Number(String(1234.5))", gives: 1234.5, note: 'Store the number, format when you show it. In tests name the language and expect U+00A0 or U+202F between groups, not a normal space.' },
  },
  {
    id: 'format-spaces', topic: 'Numbers',
    claim: 'Russian and French formats separate thousands with special spaces. `split(" ")`, `replace(" ", "")` and test comparisons with a normal space do not match.',
    wrong: { lang: 'js', expr: "[(1234567).toLocaleString('ru').includes(' '), (1234567).toLocaleString('fr').includes(' ')]", gives: [false, false] },
    right: { lang: 'js', expr: "['ru', 'fr'].map((lang) => (1234567).toLocaleString(lang).replace(/\\s/g, ' '))", gives: ['1 234 567', '1 234 567'], note: '`\\s` covers these spaces in JavaScript and Python.' },
  },
  {
    id: 'month-case', topic: 'Dates',
    claim: 'A date built from parts is wrong in languages with cases: Russian and Polish use another form of the month next to a day.',
    wrong: { lang: 'js', code: 'const date = new Date(2025, 2, 4);', expr: "`${date.getDate()} ${date.toLocaleString('ru', { month: 'long' })}`", gives: '4 март' },
    right: { lang: 'js', code: 'const date = new Date(2025, 2, 4);', expr: "date.toLocaleDateString('ru', { day: 'numeric', month: 'long' })", gives: '4 марта' },
  },
  {
    id: 'day-month-order', topic: 'Dates',
    claim: '`new Date("04.03.2025")` reads the American order. 4 March silently becomes 3 April, and 13.03 is an invalid date.',
    wrong: { lang: 'js', code: "const local = (d) => isNaN(d) ? 'invalid' : `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;", expr: "['04.03.2025', '13.03.2025'].map((text) => local(new Date(text)))", gives: ['2025-4-3', 'invalid'] },
    right: { lang: 'js', code: "const parseDay = (text) => { // day.month.year\n  const [, day, month, year] = /^(\\d{1,2})\\.(\\d{1,2})\\.(\\d{4})$/.exec(text) ?? [];\n  const date = new Date(year, month - 1, day);\n  return date.getMonth() === month - 1 ? date : null;\n};", expr: "[[2025, 2, 4], [2025, 2, 13]].map(([y, m, d], i) => +parseDay(['04.03.2025', '13.03.2025'][i]) === +new Date(y, m, d)).concat(parseDay('31.02.2025'))", gives: [true, true, null], note: 'Between programs use ISO dates, 2025-03-04.' },
  },
  {
    id: 'other-calendar', topic: 'Dates',
    claim: 'For Persian and Thai the default format uses another calendar, and for Persian other digits. Code that takes the year out of the formatted text is wrong.',
    wrong: { lang: 'js', expr: "['fa-IR', 'th-TH'].map((lang) => new Date(2025, 2, 4).toLocaleDateString(lang, { year: 'numeric' }))", gives: ['۱۴۰۳', 'พ.ศ. 2568'] },
    right: { lang: 'js', expr: "['fa-IR', 'th-TH'].map((lang) => new Date(2025, 2, 4).toLocaleDateString(`${lang}-u-ca-gregory-nu-latn`, { year: 'numeric' }).match(/\\d+/)[0])", gives: ['2025', '2025'], note: 'For logic use `getFullYear()`. The local calendar is right for showing dates to people.' },
  },
];
