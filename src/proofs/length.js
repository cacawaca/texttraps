const FAMILY = "'\\u{1F468}\\u200D\\u{1F469}\\u200D\\u{1F467}'";

const RECEIVE = `import { createServer, request } from 'node:http';
const received = (body, headers) => new Promise((done) => {
  const server = createServer(async (req, res) => { let bytes = []; for await (const c of req) bytes.push(c); done(Buffer.concat(bytes).toString()); res.end(); });
  server.listen(0, '127.0.0.1', () => { server.unref(); const sent = request({ port: server.address().port, host: '127.0.0.1', method: 'POST', headers }); sent.on('error', () => {}); sent.end(body); });
});`;

export default [
  {
    id: 'js-slice-emoji', topic: 'Cutting text',
    claim: '`slice`, `substring` and `substr` can cut an emoji or a rare Chinese character in half. The rest is an invalid string that turns into `\uFFFD` when it is saved or sent.',
    wrong: { lang: 'js', code: "const short = 'Hi 👍'.slice(0, 4);", expr: '[Buffer.from(short).toString(), short.isWellFormed()]', gives: ['Hi \uFFFD', false] },
    right: { lang: 'js', code: "const cut = (text, max) => {\n  let result = '';\n  for (const { segment } of new Intl.Segmenter().segment(text)) {\n    if (result.length + segment.length > max) break;\n    result += segment;\n  }\n  return result;\n};", expr: `[cut('Hi 👍', 4), cut('Hi 👍', 5), cut(${FAMILY}, 4)]`, gives: ['Hi ', 'Hi 👍', ''] },
  },
  {
    id: 'js-lone-surrogate', topic: 'Cutting text',
    claim: 'The half emoji stays unnoticed until `encodeURIComponent` throws, far from the line that cut the text.',
    wrong: { lang: 'js', expr: "encodeURIComponent('Hi 👍'.slice(0, 4))", throws: 'URIError' },
    right: { lang: 'js', expr: "encodeURIComponent('Hi 👍'.slice(0, 4).toWellFormed())", gives: 'Hi%20%EF%BF%BD', note: '`toWellFormed()` (Node.js 20) only stops the error. Cut correctly instead, see js-slice-emoji.' },
  },
  {
    id: 'length-units', topic: 'Counting characters',
    claim: 'JavaScript `length` counts UTF-16 units. A family emoji is 8, the Hindi word हिन्दी is 6, and readers see 1 and 2 or 3.',
    wrong: { lang: 'js', expr: `[${FAMILY}, 'हिन्दी', '👍'].map((text) => text.length)`, gives: [8, 6, 2] },
    right: { lang: 'js', code: 'const characters = (text) => [...new Intl.Segmenter().segment(text)].length;', expr: `[${FAMILY}, '👍', 'abc'].map(characters)`, gives: [1, 1, 3], note: 'Use this for counters that people see. Limits of a database or an API have their own unit: check which one.' },
  },
  {
    id: 'offsets-py-js', topic: 'Counting characters',
    claim: 'Python counts code points and JavaScript UTF-16 units. Offsets from a Python service point to the wrong place in JavaScript after the first emoji.',
    wrong: [
      { lang: 'py', code: "text = '👍👍 total 5'", expr: "text.index('total')", gives: 3 },
      { lang: 'js', code: "const text = '👍👍 total 5';", expr: 'text.slice(3, 8)', gives: '\udc4d tot' },
    ],
    right: { lang: 'js', code: "const text = '👍👍 total 5';", expr: "[...text].slice(3, 8).join('')", gives: 'total', note: 'Or let Python send UTF-16 offsets: `len(text[:i].encode("utf-16-le")) // 2`.' },
  },
  {
    id: 'reverse-split', topic: 'Counting characters',
    claim: '`split("")` takes emoji and combined letters apart. Reversing, shuffling or animating letters shows broken characters.',
    wrong: { lang: 'js', expr: "'ok👍'.split('').reverse().join('').isWellFormed()", gives: false },
    right: { lang: 'js', expr: "[...new Intl.Segmenter().segment('ok👍')].map((part) => part.segment).reverse().join('')", gives: '👍ko', note: '`[...text]` is enough for simple emoji, but not for combined ones and for Hindi.' },
  },
  {
    id: 'byte-limit', topic: 'Bytes',
    claim: 'Cutting UTF-8 at a byte limit can leave half a letter at the end, which becomes `\uFFFD`.',
    wrong: { lang: 'js', expr: "Buffer.from('Привет').subarray(0, 5).toString()", gives: 'Пр\uFFFD' },
    right: { lang: 'js', code: 'const cutBytes = (text, max) => new TextDecoder().decode(Buffer.from(text).subarray(0, max), { stream: true });', expr: "[cutBytes('Привет', 5), cutBytes('Привет', 12)]", gives: ['Пр', 'Привет'], note: 'With `stream: true` the decoder leaves out the incomplete end. Python: `data[:max].decode("utf-8", "ignore")`.' },
  },
  {
    id: 'stream-chunks', topic: 'Bytes',
    claim: '`text += chunk` decodes every piece of a stream alone. A letter on the border of two pieces is destroyed. It depends on sizes, so it happens rarely and in production.',
    wrong: { lang: 'js', before: "import { createReadStream, writeFileSync } from 'node:fs';\nwriteFileSync('a.txt', 'Привет');\nconst stream = createReadStream('a.txt', { highWaterMark: 5 });", code: "let text = '';\nfor await (const chunk of stream) text += chunk;", expr: 'text', gives: 'Пр\uFFFD\uFFFDвет' },
    right: { lang: 'js', before: "import { createReadStream, writeFileSync } from 'node:fs';\nwriteFileSync('a.txt', 'Привет');\nconst stream = createReadStream('a.txt', { highWaterMark: 5 });", code: "let text = '';\nstream.setEncoding('utf8');\nfor await (const chunk of stream) text += chunk;", expr: 'text', gives: 'Привет', note: 'For `fetch` use one `TextDecoder` for the whole stream and `decode(chunk, { stream: true })`. The same goes for the output of child processes and for LLM streams.' },
  },
  {
    id: 'content-length', topic: 'Bytes',
    claim: '`Content-Length: body.length` counts characters, not bytes. The other side gets only the start of the body.',
    wrong: { lang: 'js', before: RECEIVE, code: "const body = JSON.stringify({ city: 'Москва' });", expr: "await received(body, { 'Content-Length': body.length })", gives: '{"city":"Моск' },
    right: { lang: 'js', before: RECEIVE, code: "const body = JSON.stringify({ city: 'Москва' });", expr: "await received(body, { 'Content-Length': Buffer.byteLength(body) })", gives: '{"city":"Москва"}', note: 'Better: do not set the header, `fetch` and `http` calculate it.' },
  },
  {
    id: 'column-width', topic: 'Counting characters',
    claim: '`padEnd` and `ljust` count characters, but Chinese, Japanese and Korean letters take two columns in a terminal. Tables lose their alignment.',
    wrong: { lang: 'py', code: "import unicodedata\ncolumns = lambda text: sum(2 if unicodedata.east_asian_width(c) in 'WF' else 1 for c in text)", expr: "[columns(name.ljust(8)) for name in ('Tokyo', '東京')]", gives: [8, 10] },
    right: { lang: 'py', code: "import unicodedata\ncolumns = lambda text: sum(2 if unicodedata.east_asian_width(c) in 'WF' else 0 if unicodedata.combining(c) else 1 for c in text)\npad = lambda text, width: text + ' ' * max(0, width - columns(text))", expr: "[columns(pad(name, 8)) for name in ('Tokyo', '東京')]", gives: [8, 8], note: 'JavaScript: the npm package `string-width`.' },
  },
];
