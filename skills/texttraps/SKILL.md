---
name: texttraps
description: Code that works in English and silently fails on other languages, and what to write instead, for JavaScript, Python and SQLite. Use when writing or reviewing code that makes slugs, file names or ids from text, counts or searches words, matches text with \w or \b, sorts or lowers names, cuts strings, validates names or e-mails, handles uploads and downloads, reads or writes CSV or JSON, makes PDFs or images with text, counts LLM tokens, or scores text with ROUGE, BLEU or WER; and when a user reports empty slugs, missing search results, question marks, boxes or garbled letters.
---

# texttraps

Everything here was run (versions in the reference files). Names in brackets are proofs: `npx github:cacawaca/texttraps show <name>`.

**Test with real text.** Put these into the tests of any function that takes text from people: `Привет, мир`, `हिन्दी में`, `東京`, `José`
(and `José`.normalize('NFD')), `👨‍👩‍👧`. An empty string, a 0 or a changed letter is the bug. English tests never show it.

**Do not overdo it.** `[a-z0-9]` is right for ids, keys, CSS names, protocol fields and anything the program made itself.
Plain `sort()` and `toLowerCase()` are right for keys. The rules below are for text that people write.

## Whole text disappears, no error

| Do not | Because | Use |
| :- | :- | :- |
| JS: `/\w+/`, `/\bword\b/`, also with `u` | ASCII only: 0 words in Russian, `café` becomes `caf` [js-word-class, js-word-boundary, js-word-boundary-inside] | `[\p{L}\p{M}\p{N}_]+` with `u`; `(?<![\p{L}\p{M}\p{N}_])word(?![\p{L}\p{M}\p{N}_])` |
| slug: `.replace(/[^a-z0-9]+/g, '-')`, `[^\w\s-]` | empty for Russian, Chinese, Hindi [slug-empty, slug-w] | `/[^\p{L}\p{M}\p{N}]+/gu` after `normalize('NFC')`, and an id when the result is empty |
| npm `slugify`, Django `slugify` | empty for Hindi and Chinese; Django also for Russian [slug-packages, django-slugify] | `github-slugger`; `allow_unicode=True` (not for Hindi) |
| `.encode('ascii', 'ignore')`, `/[^\x20-\x7E]/g` | deletes all other scripts [ascii-ignore, strip-non-ascii] | remove only `\p{Cc}`; transliterate if ASCII is required |
| `secure_filename(name)` | `отчёт.pdf` becomes `pdf`, uploads overwrite each other [secure-filename] | own id plus checked extension; keep the original name in the database |
| SQLite `lower()`, `LIKE`, `NOCASE` | change A-Z only [sql-lower, sql-unique-nocase, sql-order] | a column with `casefold()` text; sort in the program |
| Python `\w` for Hindi, Thai, Tamil; `isalpha()` | splits at vowel signs [py-word-class, isalpha-hindi] | the `regex` package with `[\p{L}\p{M}\p{N}_]+` |
| `rouge_score` | 0.0 for identical non-Latin texts, 1.0 for different ones that share a Latin word [rouge-zero] | own `tokenizer=` |
| lunr | finds nothing [lunr-empty] | remove the trimmer; for Chinese, Japanese and Thai see github.com/cacawaca/anytoken |

## Wrong result, no error

- **Words.** Chinese, Japanese and Thai have no spaces: `split(' ')` counts 1. `Intl.Segmenter` with `granularity: 'word'` and `isWordLike`. [no-spaces]
- **Sentences.** `[.!?]` misses `。` and `।`, and `(?=[A-Z])` never matches Russian, so a chunker returns the whole text. `Intl.Segmenter` with `granularity: 'sentence'`. [sentence-split]
- **Scores.** Chinese and Japanese: BLEU with `tokenize='zh'` or chrF, error rate per character, not per word. [bleu-chinese, wer-chinese]
- **Features.** `CountVectorizer`, `TfidfVectorizer` and `wordcloud` need their own tokenizer for Hindi, and characters or a segmenter for Chinese. [sklearn-hindi, wordcloud-hindi]
- **Accents.** Removing `\p{M}` turns `й` into `и` and destroys Hindi. Limit it to Latin letters, use it only for search keys. [strip-accents-damage]
- **Equal text.** `й` can be one or two characters. `normalize('NFC')` where text comes in, before keys, `Set`, passwords. Names of files from a Mac too. [nfc-nfd, nfd-file-names]
- **Invisible.** `trim()` keeps U+200B. Remove it from pasted e-mails and codes, but keep U+200C and U+200D in ordinary text. [zero-width]
- **Ranges.** `[а-я]` lacks `ё`; `[a-z]` lacks `é`. `\p{Script=Cyrillic}`, `\p{L}`. [regex-yo]
- **Digits.** Python `\d` and `isdigit()` accept `١` and `²`. `[0-9]`. [digit-class]

## Stream, length and bytes

- `text += chunk` breaks a letter on the border of two chunks, rarely and in production. `stream.setEncoding('utf8')`, or one `TextDecoder` with `{ stream: true }`. [stream-chunks]
- `text.slice(0, n)` cuts emoji in half; later `encodeURIComponent` throws. Cut by `Intl.Segmenter` segments. [js-slice-emoji, js-lone-surrogate, reverse-split]
- `length` is not what people count: 8 for one family emoji. [length-units]
- Offsets from Python do not fit JavaScript after an emoji. Use `[...text]`. [offsets-py-js]
- Byte limits and `Content-Length` need `Buffer.byteLength`, not `length`. [byte-limit, content-length]
- `padEnd` and `ljust` do not align Chinese in a terminal. [column-width]

## Prompts and LLM

- `json.dumps(data)` in a prompt: Russian costs 10 times more tokens. `ensure_ascii=False`. [json-escapes-tokens]
- "4 characters per token" is 3 times too low for Chinese. Count with the tokenizer. [token-estimate]

## Files and HTTP

- `Content-Disposition`: add `filename*=UTF-8''` + encoded name. Without it Node.js throws, or `é` arrives broken. [download-name]
- multer: `Buffer.from(file.originalname, 'latin1').toString('utf8')`. [multer-name]
- `requests`: without a charset in the header set `response.encoding` before `.text`. [requests-latin1]
- `new URL(x).pathname` stays encoded: decode before comparing, `fileURLToPath` for files. `quote()` for `urllib`. [url-pathname, file-url-path, urllib-non-ascii]
- `atob` and `btoa` work with bytes: pair them with `TextDecoder` and `TextEncoder`, also for a JWT. [atob-mojibake, btoa-latin1]
- CSV: read with `utf-8-sig`, otherwise the first column has a hidden character in its name; write it for Excel only. JSON files: strip `\uFEFF`. [bom-first-column, csv-for-excel, bom-json]
- Old zip files: `ZipFile(f, metadata_encoding='cp866')`. [zip-names]
- PDF and images: the standard fonts of ReportLab, pdfkit and Pillow draw boxes or wrong letters without an error. Load a TTF that has the letters, then look at the page. [pdf-reportlab, pdf-pdfkit, image-tofu]
- A Hebrew or Arabic name inside a line moves the numbers next to it. `<bdi>` in HTML, U+2068 and U+2069 in text. [bidi-log]

## Case and order

- Lists that people see: `Intl.Collator(lang)`, with the language named. Python: PyICU or pyuca. [js-sort, collator-locale, py-sort]
- Compare without case in Python with `casefold()`, not `lower()`. [compare-lower]
- Never use a position from the lowered copy in the original: the length can change. Search with the `i` and `u` flags. [index-after-lower]
- Turkish: `toLocaleLowerCase('tr')` for Turkish text, plain `toLowerCase()` for keys. [turkish-i-text, turkish-i-code]
- `/\b\w/g` with `toUpperCase` gives `éLan`; Python `title()` gives `Don'T`. `/(?<![\p{L}\p{M}\p{N}'’])\p{L}/gu`, `string.capwords`. [js-title-case, py-title-case]

## People, numbers, dates

- Names: no list of letters. Not empty, a length limit, escape on output. [name-validation]
- E-mail: `/^[^\s@]+@[^\s@]+\.[^\s@]+$/` and a confirmation letter. [email-ascii]
- Plurals: `Intl.PluralRules`, not `n === 1`. Russian needs three forms. [plural-forms]
- `parseFloat('1,5')` is 1. Parse with the language of the user, or use `Number()` and show an error. [decimal-comma]
- Never store or parse `toLocaleString()` output; it has special spaces and other digits. [format-then-parse, format-spaces]
- Dates: ISO between programs. Format day and month together. Take the year from the date, not from formatted text. [day-month-order, month-case, other-calendar]

## Tools

`npx github:cacawaca/texttraps scan <folder>` finds a few of these in JS, TS and Python. It reports lines where text *may* come from people:
look where the value comes from before you change it. Nothing found does not mean that the code is fine.

Read only the file you need: [words and metrics](references/words.md), [slugs and validation](references/names.md),
[case, sorting, SQL](references/case-sort.md), [length and bytes](references/length.md), [plurals, numbers, dates](references/numbers-dates.md),
[files, HTTP, JSON, PDF](references/files-web.md).
