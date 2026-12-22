const SERVER = `import { createServer } from 'node:http';
const serve = (handler) => new Promise((done) => { const s = createServer(handler).listen(0, '127.0.0.1', () => { s.unref(); done('http://127.0.0.1:' + s.address().port + '/'); }); });`;
const PY_SERVER = `import threading, http.server
class Page(http.server.BaseHTTPRequestHandler):
    def log_message(*a): pass
    def do_GET(self):
        self.send_response(200); self.send_header('Content-Type', 'text/plain'); self.end_headers(); self.wfile.write('Привет'.encode())
_s = http.server.HTTPServer(('127.0.0.1', 0), Page); threading.Thread(target=_s.serve_forever, daemon=True).start()
url = f'http://127.0.0.1:{_s.server_port}/'`;
const PDF_TEXT = `import io
from pypdf import PdfReader
from reportlab.pdfgen import canvas`;
const PDFKIT = `const PDFDocument = require('pdfkit');
const made = (setup) => new Promise((done) => { const doc = new PDFDocument({ compress: false }); let raw = ''; doc.on('data', (d) => { raw += d.toString('latin1'); }); doc.on('end', () => done(raw)); setup(doc); doc.end(); });`;
const UPLOAD = `${SERVER}
const multer = require('multer');
const upload = (handler) => serve((req, res) => multer().single('file')(req, res, () => handler(req, res))).then(async (url) => {
  const form = new FormData(); form.append('file', new Blob(['x']), 'отчёт.pdf');
  return (await fetch(url, { method: 'POST', body: form })).text();
});`;
const LAWS = "const en = 'All human beings are born free and equal in dignity and rights.';\nconst hi = 'सभी मनुष्यों को गौरव और अधिकारों के मामले में जन्मजात स्वतन्त्रता और समानता प्राप्त है।';\nconst zh = '人人生而自由,在尊严和权利上一律平等。';";

export default [
  {
    id: 'json-escapes-tokens', topic: 'JSON and LLM prompts', npm: ['gpt-tokenizer'],
    claim: 'Python `json.dumps` writes non-ASCII letters as `\\u043f`. In a prompt this costs many times more tokens: 10 times for this Russian sentence.',
    wrong: { lang: 'js', code: "const { encode } = require('gpt-tokenizer'); // o200k_base\nconst text = 'Все люди рождаются свободными и равными в своем достоинстве и правах.';\nconst asPython = JSON.stringify(text).replace(/[^\\x00-\\x7F]/g, (c) => '\\\\u' + c.charCodeAt(0).toString(16).padStart(4, '0'));", expr: '[encode(JSON.stringify(text)).length, encode(asPython).length]', gives: [18, 186] },
    right: { lang: 'py', code: 'import json', expr: "[json.dumps({'a': 'мир'}), json.dumps({'a': 'мир'}, ensure_ascii=False)]", gives: ['{"a": "\\u043c\\u0438\\u0440"}', '{"a": "мир"}'], note: 'Also for files that people read or search. Write them with `encoding="utf-8"`. pandas: `to_json(force_ascii=False)`.' },
  },
  {
    id: 'token-estimate', topic: 'JSON and LLM prompts', npm: ['gpt-tokenizer'],
    claim: '"4 characters are 1 token" is made for English. For Chinese it gives 3 times too little, so a prompt that "fits" does not.',
    wrong: { lang: 'js', code: `const { encode } = require('gpt-tokenizer'); // o200k_base\nconst old = require('gpt-tokenizer/encoding/cl100k_base');\n${LAWS}`, expr: '[en, hi, zh].map((text) => [Math.ceil(text.length / 4), encode(text).length, old.encode(text).length])', gives: [[16, 13, 13], [22, 25, 84], [5, 16, 22]] },
    right: { lang: 'js', code: `const { encode } = require('gpt-tokenizer');\n${LAWS}`, expr: '[en, hi, zh].map((text) => encode(text).length)', gives: [13, 25, 16], note: 'Count with the tokenizer of your model, or with the counting endpoint of the provider. Older tokenizers are worse: `cl100k_base` needs 84 tokens for the Hindi sentence. Claude tokenizers were not measured.' },
  },
  {
    id: 'bom-first-column', topic: 'CSV and BOM',
    claim: 'CSV files saved by Excel as "CSV UTF-8" start with a BOM. The first column is then called `\\ufeffid`, and `row["id"]` is missing although it looks right on screen.',
    wrong: { lang: 'py', before: "open('a.csv', 'wb').write(b'\\xef\\xbb\\xbfid,name\\n1,Anna\\n')", code: 'import csv', expr: "next(csv.DictReader(open('a.csv', encoding='utf-8'))).get('id')", gives: null },
    right: { lang: 'py', before: "open('a.csv', 'wb').write(b'\\xef\\xbb\\xbfid,name\\n1,Anna\\n')", code: 'import csv', expr: "next(csv.DictReader(open('a.csv', encoding='utf-8-sig'))).get('id')", gives: '1', note: '`utf-8-sig` reads files with and without a BOM.' },
  },
  {
    id: 'csv-for-excel', topic: 'CSV and BOM',
    claim: 'Excel opens a CSV without a BOM in the old code page of the system, so UTF-8 letters turn into garbage. The proof shows that decoding; Excel itself was not run.',
    wrong: { lang: 'py', code: "data = 'Müller'.encode('utf-8')", expr: "data.decode('cp1252')", gives: 'MÃ¼ller' },
    right: { lang: 'py', code: "data = 'Müller'.encode('utf-8-sig')", expr: "[data[:3].hex(), data.decode('utf-8-sig')]", gives: ['efbbbf', 'Müller'], note: 'Write a BOM only in files for Excel. In other files it breaks the reader, see bom-json.' },
  },
  {
    id: 'bom-json', topic: 'CSV and BOM',
    claim: 'Node.js keeps a BOM when it reads a file, and `JSON.parse` fails on it.',
    wrong: { lang: 'js', before: "import { readFileSync, writeFileSync } from 'node:fs';\nwriteFileSync('a.json', '\\uFEFF{\"a\":1}');", expr: "JSON.parse(readFileSync('a.json', 'utf8'))", throws: 'SyntaxError' },
    right: { lang: 'js', before: "import { readFileSync, writeFileSync } from 'node:fs';\nwriteFileSync('a.json', '\\uFEFF{\"a\":1}');", expr: "[JSON.parse(readFileSync('a.json', 'utf8').replace(/^\\uFEFF/, '')), await new Response(readFileSync('a.json')).json()]", gives: [{ a: 1 }, { a: 1 }], note: '`response.json()` and `TextDecoder` remove it themselves, as the second value shows.' },
  },
  {
    id: 'atob-mojibake', topic: 'Base64',
    claim: '`atob` returns bytes, not text. Names in a JWT or a data URL come out as `Ð\\u0098Ð²Ð°Ð½`, without an error.',
    wrong: { lang: 'js', code: "const base64 = '0JjQstCw0L0=';", expr: "atob(base64) === 'Иван'", gives: false },
    right: { lang: 'js', code: "const base64 = '0JjQstCw0L0=';\nconst decode = (text) => new TextDecoder().decode(Uint8Array.from(atob(text), (c) => c.charCodeAt(0)));", expr: 'decode(base64)', gives: 'Иван', note: 'A JWT uses base64url: replace `-` with `+` and `_` with `/` first.' },
  },
  {
    id: 'btoa-latin1', topic: 'Base64',
    claim: '`btoa` throws for Russian or emoji, which is easy to see. For `é` it silently writes Latin-1, which is not valid UTF-8 for the receiver.',
    wrong: [
      { lang: 'js', expr: "btoa('Привет')", throws: 'InvalidCharacterError' },
      { lang: 'js', expr: "Buffer.from(btoa('é'), 'base64').toString('utf8')", gives: '\uFFFD' },
    ],
    right: { lang: 'js', code: 'const encode = (text) => btoa(String.fromCharCode(...new TextEncoder().encode(text)));', expr: "['é', 'Привет'].map((text) => Buffer.from(encode(text), 'base64').toString('utf8'))", gives: ['é', 'Привет'], note: 'For long texts build the string in pieces. In Node.js: `Buffer.from(text).toString("base64")`.' },
  },
  {
    id: 'download-name', topic: 'HTTP',
    claim: 'A download name outside Latin-1 in `Content-Disposition` throws in Node.js. A name with `é` is sent as Latin-1 bytes, which are not UTF-8.',
    wrong: [
      { lang: 'js', before: "import { OutgoingMessage } from 'node:http';\nconst response = new OutgoingMessage();", expr: "response.setHeader('Content-Disposition', 'attachment; filename=\"отчёт.pdf\"')", throws: 'ERR_INVALID_CHAR' },
      { lang: 'js', before: `${SERVER}\nimport { connect } from 'node:net';\nconst rawHeader = async (value) => { const url = new URL(await serve((req, res) => { res.setHeader('Content-Disposition', value); res.end(); })); const socket = connect(url.port, url.hostname); socket.end('GET / HTTP/1.0\\r\\n\\r\\n'); let bytes = ''; for await (const chunk of socket) bytes += chunk; return /filename.*/.exec(bytes)[0]; };`, expr: "await rawHeader('attachment; filename=\"résumé.pdf\"')", gives: 'filename="r\uFFFDsum\uFFFD.pdf"' },
    ],
    right: { lang: 'js', code: "const attachment = (name) => {\n  const plain = name.replace(/[^\\x20-\\x7E]|[\"\\\\%]/g, '_');\n  const encoded = encodeURIComponent(name.toWellFormed()).replace(/['()*]/g, (c) => '%' + c.charCodeAt(0).toString(16).toUpperCase());\n  return `attachment; filename=\"${plain}\"; filename*=UTF-8''${encoded}`;\n};", expr: "attachment('счёт (1).pdf')", gives: "attachment; filename=\"____ (1).pdf\"; filename*=UTF-8''%D1%81%D1%87%D1%91%D1%82%20%281%29.pdf", note: 'Or the npm package `content-disposition`.' },
  },
  {
    id: 'multer-name', topic: 'HTTP', npm: ['multer'],
    claim: 'multer decodes the name of an uploaded file as Latin-1. `отчёт.pdf` is saved as garbage.',
    wrong: { lang: 'js', before: UPLOAD, expr: "await upload((req, res) => res.end(String(req.file.originalname === 'отчёт.pdf')))", gives: 'false' },
    right: { lang: 'js', before: UPLOAD, code: "const fileName = (file) => Buffer.from(file.originalname, 'latin1').toString('utf8');", expr: 'await upload((req, res) => res.end(fileName(req.file)))', gives: 'отчёт.pdf', note: 'Remove this when multer changes: after a fix it would damage names. Run `texttraps verify multer-name` after an update.' },
  },
  {
    id: 'requests-latin1', topic: 'HTTP', pip: ['requests'],
    claim: 'When a server sends `text/plain` or `text/html` without a charset, `requests` assumes Latin-1 and `response.text` is garbage.',
    wrong: { lang: 'py', before: PY_SERVER, code: 'import requests\nresponse = requests.get(url)', expr: "[response.encoding, response.text == 'Привет']", gives: ['ISO-8859-1', false] },
    right: { lang: 'py', before: PY_SERVER, code: "import requests\nresponse = requests.get(url)\nif 'charset' not in response.headers.get('Content-Type', ''):\n    response.encoding = response.apparent_encoding", expr: 'response.text', gives: 'Привет', note: 'For HTML give `response.content` to the parser: it reads the charset from the page.' },
  },
  {
    id: 'urllib-non-ascii', topic: 'HTTP',
    claim: 'Python `urllib` does not encode an address with other letters, it fails.',
    wrong: { lang: 'py', before: PY_SERVER, code: 'from urllib.request import urlopen', expr: "urlopen(url + 'привет').status", throws: 'UnicodeEncodeError' },
    right: { lang: 'py', before: PY_SERVER, code: 'from urllib.request import urlopen\nfrom urllib.parse import quote', expr: "urlopen(url + quote('привет')).status", gives: 200, note: '`requests` and `httpx` encode it themselves.' },
  },
  {
    id: 'url-pathname', topic: 'HTTP',
    claim: '`new URL(...).pathname` stays percent-encoded. A comparison with the readable path is false, so routes and "active link" checks fail.',
    wrong: { lang: 'js', expr: "new URL('https://example.com/привет').pathname === '/привет'", gives: false },
    right: { lang: 'js', expr: "decodeURIComponent(new URL('https://example.com/привет').pathname) === '/привет'", gives: true, note: '`decodeURIComponent` throws on a broken `%`: catch it for addresses from users.' },
  },
  {
    id: 'file-url-path', topic: 'Files',
    claim: '`new URL(import.meta.url).pathname` is not a file path. In a folder with a Russian name or a space the file is not found.',
    wrong: { lang: 'js', before: "import { existsSync, writeFileSync } from 'node:fs';\nimport { pathToFileURL } from 'node:url';\nwriteFileSync('файл.txt', 'x');\nconst url = pathToFileURL('файл.txt');", expr: 'existsSync(url.pathname)', gives: false },
    right: { lang: 'js', before: "import { existsSync, writeFileSync } from 'node:fs';\nimport { pathToFileURL } from 'node:url';\nwriteFileSync('файл.txt', 'x');\nconst url = pathToFileURL('файл.txt');", code: "import { fileURLToPath } from 'node:url';", expr: 'existsSync(fileURLToPath(url))', gives: true, note: '`fs` functions also accept the URL object itself.' },
  },
  {
    id: 'zip-names', topic: 'Files',
    claim: 'Zip files made by older Windows programs store names in the local code page. Python reads them as cp437, and the names are garbage.',
    wrong: { lang: 'py', before: "import io, zipfile\n_b = io.BytesIO()\nwith zipfile.ZipFile(_b, 'w') as z: z.writestr('#####.txt', 'x')\ndata = io.BytesIO(_b.getvalue().replace(b'#####', 'отчёт'.encode('cp866')))", code: 'import zipfile', expr: "zipfile.ZipFile(data).namelist() == ['отчёт.txt']", gives: false },
    right: { lang: 'py', before: "import io, zipfile\n_b = io.BytesIO()\nwith zipfile.ZipFile(_b, 'w') as z: z.writestr('#####.txt', 'x')\ndata = io.BytesIO(_b.getvalue().replace(b'#####', 'отчёт'.encode('cp866')))", code: 'import zipfile', expr: "zipfile.ZipFile(data, metadata_encoding='cp866').namelist()", gives: ['отчёт.txt'], note: 'Python 3.11 or newer. The code page depends on the country: 866 Russian, 932 Japanese, 850 Western Europe. Names marked as UTF-8 in the file are not affected.' },
  },
  {
    id: 'pdf-reportlab', topic: 'PDF and images', pip: ['reportlab', 'pypdf'], npm: ['dejavu-fonts-ttf'],
    claim: 'ReportLab prints black boxes for letters that its standard fonts do not have, without an error.',
    wrong: { lang: 'py', before: PDF_TEXT, code: "file = io.BytesIO()\npdf = canvas.Canvas(file)\npdf.drawString(50, 700, 'Счёт 5')\npdf.save()", expr: 'PdfReader(file).pages[0].extract_text().strip()', gives: '■■■■ 5' },
    right: { lang: 'py', before: `${PDF_TEXT}\nimport os\nfont_file = os.path.join(os.environ['NODE_PATH'], 'dejavu-fonts-ttf', 'ttf', 'DejaVuSans.ttf')`, code: "from reportlab.pdfbase import pdfmetrics\nfrom reportlab.pdfbase.ttfonts import TTFont\npdfmetrics.registerFont(TTFont('Body', font_file))\nfile = io.BytesIO()\npdf = canvas.Canvas(file)\npdf.setFont('Body', 12)\npdf.drawString(50, 700, 'Счёт 5')\npdf.save()", expr: 'PdfReader(file).pages[0].extract_text().strip()', gives: 'Счёт 5', note: 'DejaVu Sans has Latin, Cyrillic, Greek and more. Chinese, Japanese, Hindi need their own font, for example Noto. ReportLab alone does not join Arabic or Hindi letters correctly.' },
  },
  {
    id: 'pdf-pdfkit', topic: 'PDF and images', npm: ['pdfkit', 'dejavu-fonts-ttf'],
    claim: 'pdfkit writes wrong characters for letters outside its standard fonts, also without an error. (pdf-lib and fpdf2 do throw.)',
    wrong: { lang: 'js', before: `${PDFKIT}\nconst textOf = (raw) => [.../\\[(.*)\\] TJ/.exec(raw)[1].matchAll(/<(\\w+)>/g)].map((m) => Buffer.from(m[1], 'hex').toString('latin1')).join('');`, code: "const pdf = await made((doc) => doc.text('Счёт'));", expr: 'textOf(pdf)', gives: 'B\u0014GE\u0014B' },
    right: { lang: 'js', before: `${PDFKIT}\nconst fontFile = require.resolve('dejavu-fonts-ttf/ttf/DejaVuSans.ttf');`, code: "const pdf = await made((doc) => doc.font(fontFile).text('Счёт'));", expr: "['0421', '0447', '0451', '0442'].every((letter) => pdf.includes(`<${letter}>`))", gives: true },
  },
  {
    id: 'image-tofu', topic: 'PDF and images', pip: ['pillow'], npm: ['dejavu-fonts-ttf'],
    claim: 'Pillow draws the same empty box for every letter that the font does not have. The default font has no Russian and no Chinese.',
    wrong: { lang: 'py', code: "from PIL import Image, ImageDraw, ImageFont\nfont = ImageFont.load_default(20)\ndef picture(text):\n    image = Image.new('L', (40, 40)); ImageDraw.Draw(image).text((5, 5), text, font=font, fill=255); return image.tobytes()", expr: "[picture('ж') == picture('д'), picture('日') == picture('本')]", gives: [true, true] },
    right: { lang: 'py', before: "import os\nfont_file = os.path.join(os.environ['NODE_PATH'], 'dejavu-fonts-ttf', 'ttf', 'DejaVuSans.ttf')", code: "from PIL import Image, ImageDraw, ImageFont\nfont = ImageFont.truetype(font_file, 20)\ndef picture(text):\n    image = Image.new('L', (40, 40)); ImageDraw.Draw(image).text((5, 5), text, font=font, fill=255); return image.tobytes()\nmissing = lambda c: picture(c) == picture('\\uffff')", expr: "[missing('ж'), missing('é'), missing('日')]", gives: [false, false, true], note: 'The comparison with U+FFFF is a quick test whether a font has a letter.' },
  },
  {
    id: 'bidi-log', topic: 'Right-to-left text', pip: ['python-bidi'],
    claim: 'A Hebrew or Arabic name in the middle of a line moves the number after it to its other side. Logs, tables and chat lines are read wrongly, although the data is right.',
    wrong: { lang: 'py', code: "from bidi import get_display # shows what a terminal or browser draws, from left to right\nline = 'user דוד 10 failed'", expr: 'get_display(line)', gives: 'user 10 דוד failed'.replace('דוד', [...'דוד'].reverse().join('')) },
    right: { lang: 'py', code: "from bidi import get_display\nline = 'user \\u2068דוד\\u2069 10 failed'", expr: "get_display(line).replace('\\u2068', '').replace('\\u2069', '')", gives: `user ${[...'דוד'].reverse().join('')} 10 failed`, note: 'U+2068 and U+2069 isolate the name. In HTML use `<bdi>`. Do not store these characters in the data.' },
  },
];
