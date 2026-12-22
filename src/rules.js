const JS = new Set(['.js', '.mjs', '.cjs', '.jsx', '.ts', '.mts', '.cts', '.tsx', '.vue', '.svelte']);
const PY = new Set(['.py', '.pyi']);
export const languageOf = (extension) => (JS.has(extension) ? 'js' : PY.has(extension) ? 'py' : null);

const near = ({ lines, index }, before, after) => lines.slice(Math.max(0, index - before), index + after + 1).join('\n');

// A replacement of everything outside A-Z and digits. `\w` is ASCII only in JavaScript.
const JS_ASCII_ONLY = /\.replace(?:All)?\(\s*\/\[\^(?=[^\]]*(?:a-z|\\w))(?:a-z|A-Z|0-9|\\w|\\d|\\s|\\?[-_ .])+\][+*]?\/[a-z]*\s*,/i;
const PY_ASCII_ONLY = /re\.sub\(\s*r?(['"])\[\^(?=[^\]]*a-z)(?:a-z|A-Z|0-9|\\d|\\s|\\?[-_ .])+\][+*]?\1/i;
const JS_STRIPS = /\.replace(?:All)?\(\s*\/\[\^\\(?:x00|x20|u0000|u0020)-\\(?:x7[EF]|u007[EF])\][+*]?\/[a-z]*\s*,\s*(['"`]).?\1/i;
const PY_STRIPS = /\.encode\(\s*['"]ascii['"]\s*,\s*(?:errors\s*=\s*)?['"]ignore['"]|re\.sub\(\s*r?(['"])\[\^\\x[02]0-\\x7[EF]\][+*]?\1\s*,\s*r?(['"]).?\2/i;
const SLUG_WORDS = /slug|permalink|title|heading|headline|topic|anchor/i;
const TRANSLITERATES = /translit|unidecode|anyascii|pinyin|\\p\{|encodeURI|ascii_text/i;
// Names made by the program itself: nothing in them comes from people.
const MACHINE_NAMES = /path|root|prefix|\.id\b|url|namespace|css|class_?name|env\b|branch|docker|host|tool_?name|column|table_?name|collection/i;

/** True when a variable was filled just above with a fixed text or only ids and dates, such as `backup-${timestamp}.zip`. */
function isBuiltFromIds({ lines, index }, name) {
  const assigned = new RegExp(`\\b${name}\\s*(?::\\s*\\w+\\s*)?=\\s*f?(['"\`])(.*)\\1`);
  const above = name && lines.slice(Math.max(0, index - 60), index).findLast((line) => assigned.test(line) && !/disposition|attachment/i.test(line));
  return Boolean(above) && !(assigned.exec(above)[2].match(/\{[^}]*\}/g) ?? []).some((part) => /name|title|label|subject|original/i.test(part));
}

/** Each rule: the trap it points to, and `find`, which returns the match in one line or null. */
export const rules = [
  {
    id: 'slug', trap: 'slug-empty', message: 'removes every letter outside A-Z: a Russian or Chinese title gives an empty slug',
    find: (at) => {
      const match = (at.lang === 'js' ? JS_ASCII_ONLY : PY_ASCII_ONLY).exec(at.line);
      if (!match) return null;
      const context = near(at, 5, 2);
      return SLUG_WORDS.test(context) && !TRANSLITERATES.test(near(at, 8, 2)) && !MACHINE_NAMES.test(at.line) ? match : null;
    },
  },
  {
    id: 'word-count', trap: 'js-word-class', message: 'sees only A-Z words: 0 words in Russian',
    find: (at) => {
      const match = at.lang === 'js' && /(?:\.match\(\s*\/\(?(?:\\b)?\(?\\w(?:\+|\{\d+,\d*\})\)?(?:\\b)?\/[giu]+|\.split\(\s*\/\\W\+\/[giu]*)\s*\)/.exec(at.line);
      return match && /word|token|text|title|search|query|content|phrase/i.test(near(at, 2, 0)) ? match : null;
    },
  },
  {
    id: 'title-case', trap: 'js-title-case', message: 'makes a capital after é or ü, and none in Russian',
    find: (at) => {
      const match = at.lang === 'js' && /\.replace(?:All)?\(\s*\/\\b\(?(?:\\w|\[a-z\])\)?\/g/i.exec(at.line);
      const fromId = /\.replace(?:All)?\(\s*(?:\/(?:\[[-_. ]+\]|[-_])\+?\/g|['"][-_]['"])/; // a label made from an id such as `user_name`
      return match && /toUpperCase|toLocaleUpperCase/.test(near(at, 0, 2)) && !fromId.test(near(at, 1, 0)) ? match : null;
    },
  },
  {
    id: 'ascii-only', trap: 'strip-non-ascii', message: 'deletes or replaces every letter outside English',
    find: (at) => {
      const match = (at.lang === 'js' ? JS_STRIPS : PY_STRIPS).exec(at.line);
      return match && !/filename\*|base64|fallback/i.test(near(at, 3, 3)) ? match : null;
    },
  },
  {
    id: 'name-check', trap: 'name-validation', message: 'accepts only A-Z in a name: rejects José and Иван',
    find: ({ line }) => /\^\[(?=[^\]]*a-z)(?=[^\]]*(?:\\s| |'))(?:a-z|A-Z|\\s|\\-|\\'|[ '.,-])+\][+*]?(?:\{[\d, ]+\})?\$/i.exec(line),
  },
  {
    id: 'atob-text', trap: 'atob-mojibake', message: 'atob returns bytes: names outside ASCII become garbage',
    find: ({ line, lang }) => (lang === 'js' && !/decodeURIComponent\(\s*escape|TextDecoder/.test(line) ? /JSON\.parse\(\s*(?:window\.|globalThis\.)?atob\(/.exec(line) : null),
  },
  {
    id: 'chunk-text', trap: 'stream-chunks', message: 'decodes each chunk alone: a letter on the border is destroyed',
    find: (at) => {
      const match = at.lang === 'js' && /\.on\(\s*['"]data['"]\s*,\s*(?:async\s*)?(?:function\s*\w*\s*)?\(?\s*(\w+)/.exec(at.line);
      if (!match) return null;
      const adds = new RegExp(`\\+=\\s*(?:String\\(\\s*)?${match[1]}\\b(?!\\.(?:length|byteLength))`);
      return adds.test(near(at, 0, 2)) && !/setEncoding|TextDecoder|StringDecoder|encoding:\s*['"]utf|createHash|latin1|['"](?:binary|hex|base64)['"]/i.test(near(at, 12, 12)) ? match : null;
    },
  },
  {
    id: 'download-name', trap: 'download-name', message: 'a name outside ASCII breaks this header: add filename*=UTF-8\'\'',
    find: (at) => {
      const match = /attachment;\s*filename=\\?["']?(?:\$\{|\{(?=[^}]*name)|["'] ?\+ ?)(?![^}]*\.(?:id|zip)\b|\w*Id\})(\w*)/i.exec(at.line);
      return match && !/filename\*|encodeURI|quote\(|rfc5987|safe|sanitiz/i.test(near(at, 4, 4)) && !isBuiltFromIds(at, match[1]) ? match : null;
    },
  },
  {
    id: 'secure-filename', trap: 'secure-filename', message: 'turns отчёт.pdf into "pdf": uploads overwrite each other',
    find: ({ line, lang, lines }) => {
      const match = lang === 'py' && /(?<!def )(?<![.\w])secure_filename\((?!\s*f?["'])/.exec(line);
      return match && lines.some((text) => /from werkzeug.*import/.test(text)) ? match : null;
    },
  },
  {
    id: 'file-url-path', trap: 'file-url-path', message: 'stays percent-encoded: the file is not found in a folder with a space or a non-ASCII name',
    find: ({ line, lang }) => (lang === 'js' ? /(?<!decodeURI\(\s*|decodeURIComponent\(\s*)new URL\((?:[^()]*,\s*)?import\.meta\.url\)\.pathname/.exec(line) : null),
  },
  {
    id: 'sentence-split', trap: 'sentence-split', message: 'knows only . ! ?: a Chinese or Hindi text is one sentence',
    find: ({ line }) => (/[。।]|\\u3002/.test(line) ? null : /(?:split|re\.compile)\(\s*(?:r?['"]|\/)\(?(?:\(\?<=\[[.!?]+\]\)|\[[.!?]{2,3}\]\+?)/.exec(line)),
  },
  {
    id: 'rouge', trap: 'rouge-zero', message: 'the default tokenizer gives 0.0 for any text without Latin letters',
    find: (at) => {
      const match = at.lang === 'py' && /(?<!class )\bRougeScorer\(/.exec(at.line);
      return match && !/tokenizer\s*=/.test(near(at, 0, 4)) && at.lines.some((text) => /\brouge_score\b/.test(text)) ? match : null;
    },
  },
  {
    id: 'sqlite-case', trap: 'sql-lower', message: 'SQLite changes the case of A-Z only: other letters do not match',
    find: ({ line, lines }) => {
      const match = /\b(?:LOWER|UPPER)\(\s*[\w."]+\s*\)\s*(?:NOT\s+)?(?:LIKE|=|IN)\s|(?:[=<>]\s*[?:@$][\w]*|LIKE\s+[?:@$]\w*|ORDER\s+BY\s[^"]*?)\s+COLLATE\s+NOCASE/i.exec(line);
      return match && lines.some((text) => /sqlite/i.test(text)) && !lines.some((text) => /create_function|createFunction|\.function\(/.test(text)) ? match : null;
    },
  },
];

const IGNORE = /texttraps:\s*ignore(?!-file)/;
const IGNORE_FILE = /texttraps:\s*ignore-file/;
const COMMENT = { js: /^\s*(?:\/\/|\*|\/\*)/, py: /^\s*#/ };

/** Finds traps in one file. Returns { rule, trap, message, line, column, text }. */
export function scanText(text, lang) {
  const lines = text.split(/\r?\n/);
  if (!lang || lines.slice(0, 10).some((line) => IGNORE_FILE.test(line))) return [];
  return lines.flatMap((line, index) => {
    if (line.length > 1000 || COMMENT[lang].test(line) || IGNORE.test(line) || IGNORE.test(lines[index - 1] ?? '')) return [];
    return rules.flatMap(({ id, trap, message, find }) => {
      const match = find({ line, lines, index, lang });
      return match ? [{ rule: id, trap, message, line: index + 1, column: match.index + 1, text: line.trim() }] : [];
    });
  });
}
