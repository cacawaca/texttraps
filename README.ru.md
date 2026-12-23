# texttraps

![texttraps: код, который молча ломается не на английском](docs/cover.svg)

**Код проходит все тесты на английском и молча ломается на других языках: slug пустой, поиск ничего не находит, метрика показывает 0.0.**

[English version](README.md)

Проверенный справочник, небольшой сканер и скилл для ИИ-агентов. 74 ловушки в JavaScript, Python и SQLite. Для каждой указаны неправильный код, его результат, правильный код и проверка, которую можно запустить:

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

В JavaScript `\w` не видит русских букв даже с флагом `u`. Справочник написан по-английски: его читает и модель.

## Несколько примеров

| Код | Что происходит |
| :- | :- |
| `rouge_score` для двух одинаковых русских текстов | 0.0 |
| sacreBLEU для китайского с одним неверным иероглифом | 0 |
| `secure_filename('отчёт.pdf')` | `pdf`, и следующий файл его затирает |
| SQLite: `lower('МОСКВА')` | `МОСКВА` |
| `title.replace(/[^a-z0-9]+/g, '-')` | пустой slug для русского, хинди, китайского |
| `[а-яА-Я]` | не содержит `ё` |
| `sort()` | ставит `ё` после `я` |
| `json.dumps(data)` в промпте | русская фраза стоит в 10 раз больше токенов |
| `body += chunk` | изредка вместо буквы появляется `��`, обычно уже у пользователей |
| `parseFloat('1,5')` | 1 |

## Найти такое в своём коде

```console
$ npx github:cacawaca/texttraps scan src
src/lib/utils.ts:2  slug: removes every letter outside A-Z: a Russian or Chinese title gives an empty slug [slug-empty]
    const words = name.replace(/[^a-zA-Z0-9\s]/g, "");

1 found in 1 file. The fix: texttraps show <name in brackets>. Is the text always ASCII? Then ignore it.
```

Сканер читает JS, TS, Vue, Svelte и Python. В нём 13 правил, только для того, что можно распознать надёжно. `[a-z0-9]` часто уместно, поэтому о нём сообщается лишь рядом со словами вроде slug или title. Строку можно пропустить комментарием `texttraps: ignore`, файл — `texttraps: ignore-file`.

## Скилл для Claude Code и других агентов

```
/plugin marketplace add cacawaca/texttraps
/plugin install texttraps@texttraps
```

Для других агентов скопируйте `skills/texttraps` или сошлитесь на `SKILL.md` из AGENTS.md. В нём около 90 строк, подробности лежат в шести файлах, которые читаются по необходимости.

## Команды

| Команда | Что делает |
| :- | :- |
| `scan <пути>` | ищет ловушки; `--tests` включает тесты, `--skip <правило>` отключает правило |
| `list [слова]`, `show <имена>` | справочник |
| `verify [имена]` | запускает проверки; `--modules <папка>` и `--python <файл>` указывают, где лежат пакеты для них |
| `docs [--write]` | для разработчиков: сверяет или обновляет справочник |

`--json` работает со `scan`, `list` и `verify`. Коды возврата: 0 — всё хорошо, 1 — что-то найдено или не доказано, 2 — неверный вызов.

Для 56 проверок хватает Node.js 20 и Python 3. Остальным нужен пакет: без него проверка пишет «not run», а не «ok». Сама программа ничего не устанавливает. Значения сравниваются точно, поэтому проверка упадёт, когда библиотеку исправят; CI раз в неделю запускает их все на свежих версиях.

## Как часто сканер прав

Прочитано вручную 22.12.2026 в файлах из поиска GitHub по каждой теме, по одной находке на репозиторий (для `secure-filename` некоторые репозитории попали дважды). По ходу чтения часть правил стала строже; находки, которых они больше не дают, не учтены. «Прав» значит: строка делает то, что написано в сообщении, и текст в ней может прийти от людей. Верны 317 находок из 342, по правилам — от 25 из 30 (`download-name`) до 25 из 25 (`sentence-split`); таблица есть в [английской версии](README.md#how-often-the-scanner-is-right).

Эти файлы подобраны по теме. В 20 целых открытых приложениях (24 887 файлов) сканер дал 51 находку, верны 42. На 15 из этих 20 правила настраивались. В 5 приложениях, которых правила раньше не видели, нашлось всего 5 мест, верных 2 (одну из ложных тревог с тех пор исправили). Для точной доли этого мало, но ждите результата хуже, чем 42 из 51. Правило `rouge` находит вызов надёжно, но важно оно, только если тексты не на английском. Оценки наши: код мы читали, но проекты не запускали.

Правила, которые ошибались слишком часто, убраны: `\b` в `new RegExp`, `.title()` в Python, `json.dumps` рядом с промптами, `btoa`, `Content-Length`, шаблоны почты.

## Что оказалось неправдой

- «С флагом `u` `\w` понимает Юникод». В JavaScript — нет.
- «В Python 3 `\w` подходит для всех языков». Для хинди, тайского и тамильского — нет.
- «Ошибку ROUGE сразу видно». Два разных русских текста получают 1.0, если в обоих есть `GPT-4`.
- «lodash и validator знают только латиницу». `kebabCase`, `words` и `isEmail` справились с русским.
- «`btoa` всегда падает». Для `é` — нет: получаются байты, которые не являются UTF-8.
- «Русский и хинди стоят в разы больше токенов». С `o200k_base` — меньше чем вдвое, со старым `cl100k_base` хинди дороже более чем в 6 раз.

## Ограничения

- Проверено с Node.js 20, 22 и 24 и Python 3.14 на одном компьютере с Windows. PostgreSQL, MySQL, Java, .NET и Excel не запускались; где они упомянуты, это сказано.
- Сканер видит отдельные строки и не знает, откуда пришло значение. Большинство из 74 ловушек сканером не найти.
- Примеры на хинди, китайском, арабском и иврите проверены кодом, а не носителями языка.
- Стал ли агент писать лучше с этим скиллом, не измерялось.

Рядом: [anytoken](https://github.com/cacawaca/anytoken) — токенизаторы для поиска, [winwise](https://github.com/cacawaca/winwise) — кодировки в оболочках Windows, [awesome-falsehood](https://github.com/kdeldycke/awesome-falsehood) — статьи об именах, датах и адресах.


## Лицензия

<!-- family -->
## Другие инструменты

Маленькие, без зависимостей, каждый делает одно дело.

| | |
| :- | :- |
| **Экономия токенов** | [bigreads](https://github.com/cacawaca/bigreads) · [cachebreak](https://github.com/cacawaca/cachebreak) · [codeskim](https://github.com/cacawaca/codeskim) · [ctxbill](https://github.com/cacawaca/ctxbill) · [jsonslim](https://github.com/cacawaca/jsonslim) · [schemabrief](https://github.com/cacawaca/schemabrief) · [abbench](https://github.com/cacawaca/abbench) |
| **Дизайн** | [a11ypeek](https://github.com/cacawaca/a11ypeek) · [contrastfix](https://github.com/cacawaca/contrastfix) · [darkgap](https://github.com/cacawaca/darkgap) · [design-direction](https://github.com/cacawaca/design-direction) · [huekit](https://github.com/cacawaca/huekit) · [offgrid](https://github.com/cacawaca/offgrid) · [sloplook](https://github.com/cacawaca/sloplook) · [spriteproof](https://github.com/cacawaca/spriteproof) |
| **Безопасность** | [hiddenink](https://github.com/cacawaca/hiddenink) · [redactpipe](https://github.com/cacawaca/redactpipe) · [skillguard](https://github.com/cacawaca/skillguard) · [staylane](https://github.com/cacawaca/staylane) |
| **Код и агенты** | [shiftbook](https://github.com/cacawaca/shiftbook) · [agentsync](https://github.com/cacawaca/agentsync) · [diffdesk](https://github.com/cacawaca/diffdesk) · [envgap](https://github.com/cacawaca/envgap) · [ghostimport](https://github.com/cacawaca/ghostimport) · [handoff](https://github.com/cacawaca/handoff) · [lazyscan](https://github.com/cacawaca/lazyscan) · [realapi](https://github.com/cacawaca/realapi) · [truexit](https://github.com/cacawaca/truexit) · [winwise](https://github.com/cacawaca/winwise) |
| **Разработка ИИ-приложений** | [anytoken](https://github.com/cacawaca/anytoken) · [fakellm](https://github.com/cacawaca/fakellm) · [jsonmend](https://github.com/cacawaca/jsonmend) · [mcpcheck](https://github.com/cacawaca/mcpcheck) · [mdchunk](https://github.com/cacawaca/mdchunk) · [minieval](https://github.com/cacawaca/minieval) · [sturdyfetch](https://github.com/cacawaca/sturdyfetch) |
| **Тексты и данные** | [csvpeek](https://github.com/cacawaca/csvpeek) · [deslop](https://github.com/cacawaca/deslop) · [i18ngap](https://github.com/cacawaca/i18ngap) · [keepaccents](https://github.com/cacawaca/keepaccents) · [readmeproof](https://github.com/cacawaca/readmeproof) · [srtcheck](https://github.com/cacawaca/srtcheck) |
<!-- /family -->

MIT
