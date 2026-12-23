# texttraps

![texttraps: Code that silently breaks on non-English text](docs/cover.svg)

**Code that works in every English test and silently fails for everyone else: the slug is empty, the search finds nothing, the metric says 0.0.**

[Русская версия](README.ru.md)

A tested reference, a small scanner and a skill for AI agents. 74 traps in JavaScript, Python and SQLite. Each has the wrong code, what it gives, the code to use, and a proof you can run:

```console
$ npx github:cacawaca/texttraps show js-word-class
js-word-class
In JavaScript \w is [A-Za-z0-9_], also with the u flag. Words in other scripts are not found, and words with accents are cut.

Wrong (JavaScript):
    ['Привет, мир', 'naïve café'].map((text) => text.match(/\b\w+\b/gu))
    // -> [null,["na","ve","caf"]]

Use (JavaScript):
    ['Привет, мир', 'naïve café', 'हिन्दी में'].map((text) => text.match(/[\p{L}\p{M}\p{N}_]+/gu))
    // -> [["Привет","мир"],["naïve","café"],["हिन्दी","में"]]
  \p{M} is needed: without it Hindi words break at their vowel signs. For Chinese, Japanese and Thai see no-spaces.
```

## Some of what is in it

| Code | What really happens |
| :- | :- |
| `rouge_score` on two identical Russian texts | 0.0 |
| sacreBLEU on Chinese with one wrong character | 0 |
| `secure_filename('отчёт.pdf')` | `pdf`, and the next upload overwrites it |
| SQLite: `lower('МОСКВА')` | `МОСКВА` |
| `title.replace(/[^a-z0-9]+/g, '-')` | an empty slug for Russian, Hindi, Chinese |
| `re.findall(r'\w+', 'हिन्दी में')` in Python | four single letters |
| `json.dumps(data)` in a prompt | 10 times more tokens for a Russian sentence |
| `body += chunk` | now and then a letter becomes `��`, in production |
| `parseFloat('1,5')` | 1 |

## Find them in your code

```console
$ npx github:cacawaca/texttraps scan src
src/lib/utils.ts:2  slug: removes every letter outside A-Z: a Russian or Chinese title gives an empty slug [slug-empty]
    const words = name.replace(/[^a-zA-Z0-9\s]/g, "");

1 found in 1 file. The fix: texttraps show <name in brackets>. Is the text always ASCII? Then ignore it.
```

It reads JS, TS, Vue, Svelte and Python, and has 13 rules, only for patterns that can be recognised reliably. `[a-z0-9]` is often right, so it is reported only next to words such as slug or title. Ignore a line with a comment `texttraps: ignore`, a file with `texttraps: ignore-file`.

## The skill, for Claude Code and others

```
/plugin marketplace add cacawaca/texttraps
/plugin install texttraps@texttraps
```

For other agents copy `skills/texttraps`, or link to its `SKILL.md` from AGENTS.md. It is about 90 lines; details are in six files that are read only when needed.

## Commands

| Command | Effect |
| :- | :- |
| `scan <paths>` | find traps; `--tests` includes tests, `--skip <rule>` leaves a rule out |
| `list [words]`, `show <names>` | the reference |
| `verify [names]` | run the proofs here; `--modules <folder>` and `--python <file>` say where packages for proofs are |
| `docs [--write]` | for contributors: check or rewrite the reference files |

`--json` works with `scan`, `list` and `verify`. Exit codes: 0 ok, 1 something found or not proved, 2 bad usage.

56 proofs need only Node.js 20 and Python 3. The others need a package; without it they say "not run", never "ok". Nothing is installed for you. A proof compares exact values, so it fails when a library fixes itself, and CI runs them all every week with the newest versions.

## How often the scanner is right

Read by hand on 2026-12-22 in files found by GitHub code search for each topic, one hit per repository (for `secure-filename` some repositories are in it twice). Some rules were made stricter during the reading; hits that they no longer report are not counted. "Right" means: the line does what the message says, and the text can come from people.

| Rule | Right / read | Rule | Right / read |
| :- | -: | :- | -: |
| slug | 54 / 60 | sentence-split | 25 / 25 |
| download-name | 25 / 30 | sqlite-case | 22 / 25 |
| secure-filename | 30 / 30 | atob-text | 22 / 25 |
| chunk-text | 29 / 30 | file-url-path | 22 / 23 |
| ascii-only | 27 / 30 | name-check | 21 / 22 |
| title-case | 26 / 27 | word-count | 14 / 15 |

Those files were chosen by topic. In 20 whole open-source apps (24,887 files) the scanner gave 51 hits, 42 of them right. The rules were tuned on 15 of the 20. On the 5 apps they had never seen there were only 5 hits, and 2 were right (one of the false alarms is fixed since). That is too few to give a rate, but expect less than 42 of 51 on your code. The rule `rouge` finds the call reliably, but it matters only if your texts are not English. Judgements are ours, by reading, without running those projects.

Dropped because they were wrong too often: `\b` in `new RegExp`, Python `.title()`, `json.dumps` near prompts, `btoa`, `Content-Length`, e-mail patterns.

## Beliefs that turned out wrong

- "`\w` with the `u` flag knows Unicode." Not in JavaScript.
- "Python 3 `\w` handles all languages." Not Hindi, Thai or Tamil.
- "ROUGE fails visibly." A Russian pair scores 1.0 when both contain the same `GPT-4`.
- "lodash and validator are ASCII only." `kebabCase`, `words` and `isEmail` handled Russian correctly.
- "`btoa` always throws." Not for `é`: it writes bytes that are not UTF-8.
- "Hindi and Russian cost several times more tokens." With `o200k_base` less than 2 times; with the older `cl100k_base` over 6 times for Hindi.

## Limits

- Tested with Node.js 20, 22 and 24 and Python 3.14 on one Windows PC. PostgreSQL, MySQL, Java, .NET and Excel were not run; where they are mentioned, the text says so.
- The scan sees single lines, not where a value comes from. Most of the 74 traps cannot be scanned for.
- Hindi, Chinese, Arabic and Hebrew examples were checked by code, not by native readers.
- Whether an agent writes better code with this skill was not measured.

Related: [anytoken](https://github.com/cacawaca/anytoken) for search tokenizers, [winwise](https://github.com/cacawaca/winwise) for encodings in Windows shells, [awesome-falsehood](https://github.com/kdeldycke/awesome-falsehood) for reading about names, dates and addresses.

<!-- family -->
## More tools

Small, no dependencies, one job each.

| | |
| :- | :- |
| **Saving tokens** | [bigreads](https://github.com/cacawaca/bigreads) · [cachebreak](https://github.com/cacawaca/cachebreak) · [codeskim](https://github.com/cacawaca/codeskim) · [ctxbill](https://github.com/cacawaca/ctxbill) · [jsonslim](https://github.com/cacawaca/jsonslim) · [schemabrief](https://github.com/cacawaca/schemabrief) · [abbench](https://github.com/cacawaca/abbench) |
| **Design** | [a11ypeek](https://github.com/cacawaca/a11ypeek) · [contrastfix](https://github.com/cacawaca/contrastfix) · [darkgap](https://github.com/cacawaca/darkgap) · [design-direction](https://github.com/cacawaca/design-direction) · [huekit](https://github.com/cacawaca/huekit) · [offgrid](https://github.com/cacawaca/offgrid) · [sloplook](https://github.com/cacawaca/sloplook) · [spriteproof](https://github.com/cacawaca/spriteproof) |
| **Safety** | [hiddenink](https://github.com/cacawaca/hiddenink) · [redactpipe](https://github.com/cacawaca/redactpipe) · [skillguard](https://github.com/cacawaca/skillguard) · [staylane](https://github.com/cacawaca/staylane) |
| **Code and agents** | [shiftbook](https://github.com/cacawaca/shiftbook) · [agentsync](https://github.com/cacawaca/agentsync) · [diffdesk](https://github.com/cacawaca/diffdesk) · [envgap](https://github.com/cacawaca/envgap) · [ghostimport](https://github.com/cacawaca/ghostimport) · [handoff](https://github.com/cacawaca/handoff) · [lazyscan](https://github.com/cacawaca/lazyscan) · [realapi](https://github.com/cacawaca/realapi) · [truexit](https://github.com/cacawaca/truexit) · [winwise](https://github.com/cacawaca/winwise) |
| **Building AI apps** | [anytoken](https://github.com/cacawaca/anytoken) · [fakellm](https://github.com/cacawaca/fakellm) · [jsonmend](https://github.com/cacawaca/jsonmend) · [mcpcheck](https://github.com/cacawaca/mcpcheck) · [mdchunk](https://github.com/cacawaca/mdchunk) · [minieval](https://github.com/cacawaca/minieval) · [sturdyfetch](https://github.com/cacawaca/sturdyfetch) |
| **Text and data** | [csvpeek](https://github.com/cacawaca/csvpeek) · [deslop](https://github.com/cacawaca/deslop) · [i18ngap](https://github.com/cacawaca/i18ngap) · [keepaccents](https://github.com/cacawaca/keepaccents) · [readmeproof](https://github.com/cacawaca/readmeproof) · [srtcheck](https://github.com/cacawaca/srtcheck) |
<!-- /family -->

## License

MIT
