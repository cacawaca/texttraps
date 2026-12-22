const PY_WORDS = `import re, unicodedata
def words(text):
    keep = lambda c: unicodedata.category(c)[0] in 'LMN' or c == '_'
    return ''.join(c if keep(c) else ' ' for c in text).split()`;

export default [
  {
    id: 'js-word-class', topic: 'Regular expressions',
    claim: 'In JavaScript `\\w` is `[A-Za-z0-9_]`, also with the `u` flag. Words in other scripts are not found, and words with accents are cut.',
    wrong: { lang: 'js', expr: "['Привет, мир', 'naïve café'].map((text) => text.match(/\\b\\w+\\b/gu))", gives: [null, ['na', 've', 'caf']] },
    right: { lang: 'js', expr: "['Привет, мир', 'naïve café', 'हिन्दी में'].map((text) => text.match(/[\\p{L}\\p{M}\\p{N}_]+/gu))", gives: [['Привет', 'мир'], ['naïve', 'café'], ['हिन्दी', 'में']], note: '`\\p{M}` is needed: without it Hindi words break at their vowel signs. For Chinese, Japanese and Thai see no-spaces.' },
  },
  {
    id: 'js-word-boundary', topic: 'Regular expressions',
    claim: 'In JavaScript `\\b` sees no boundary next to a non-ASCII letter, with or without the `u` flag. Whole-word search, highlighting and word filters find nothing.',
    wrong: { lang: 'js', expr: "/\\bкот\\b/iu.test('мой кот спит')", gives: false },
    right: { lang: 'js', code: "const word = '[\\\\p{L}\\\\p{M}\\\\p{N}_]';\nconst whole = (text) => new RegExp(`(?<!${word})${text}(?!${word})`, 'iu'); // escape `text` if it comes from a user", expr: "[whole('кот').test('мой кот спит'), whole('кот').test('который час')]", gives: [true, false] },
  },
  {
    id: 'js-word-boundary-inside', topic: 'Regular expressions',
    claim: 'The same `\\b` finds a boundary where there is none: an ASCII word next to an accented letter counts as whole.',
    wrong: { lang: 'js', expr: "'résumé'.replace(/\\bsum\\b/g, 'total')", gives: 'rétotalé' },
    right: { lang: 'js', expr: "'résumé'.replace(/(?<![\\p{L}\\p{M}\\p{N}_])sum(?![\\p{L}\\p{M}\\p{N}_])/gu, 'total')", gives: 'résumé' },
  },
  {
    id: 'py-word-class', topic: 'Regular expressions',
    claim: 'Python `\\w` knows letters of all scripts but not combining marks, so Hindi, Thai, Tamil and decomposed accents fall apart.',
    wrong: { lang: 'py', code: 'import re', expr: "re.findall(r'\\w+', 'हिन्दी में')", gives: ['ह', 'न', 'द', 'म'] },
    right: { lang: 'py', code: PY_WORDS, expr: "[words('हिन्दी में'), words('Привет, мир!')]", gives: [['हिन्दी', 'में'], ['Привет', 'мир']], note: 'Shorter with the `regex` package: `regex.findall(r"[\\p{L}\\p{M}\\p{N}_]+", text)`.' },
  },
  {
    id: 'regex-yo', topic: 'Regular expressions',
    claim: '`[а-яА-Я]` does not contain `ё` and `Ё`, and `[a-zA-Z]` contains no accented letter. A range follows code points, not an alphabet.',
    wrong: { lang: 'py', code: 'import re', expr: "re.findall('[а-яА-Я]+', 'Ёлка и ещё')", gives: ['лка', 'и', 'ещ'] },
    right: { lang: 'js', expr: "'Ёлка и ещё'.match(/\\p{Script=Cyrillic}+/gu)", gives: ['Ёлка', 'и', 'ещё'], note: 'In Python write `[а-яёА-ЯЁ]`, or `[^\\W\\d_]` for any letter. Ukrainian, Kazakh and others have more letters outside `а-я`.' },
  },
  {
    id: 'digit-class', topic: 'Regular expressions',
    claim: 'Python `\\d` and `isdigit()` accept digits of other scripts and superscripts. What they accept is not always a number.',
    wrong: { lang: 'py', code: "text = '²'", expr: "int(text) if text.isdigit() else None", throws: 'ValueError' },
    right: { lang: 'py', code: 'import re', expr: "[bool(re.fullmatch(r'[0-9]+', t)) for t in ('123', '²', '١٢٣')] + [int('١٢٣')]", gives: [true, false, false, 123], note: 'To accept other digits on purpose use `isdecimal()`: everything it accepts works with `int()`. JavaScript `\\d` is only 0-9.' },
  },
  {
    id: 'no-spaces', topic: 'Words and sentences',
    claim: 'Chinese, Japanese and Thai do not put spaces between words. `split(" ")` returns one "word" for a whole text, so word counts, limits and reading time are wrong.',
    wrong: { lang: 'js', expr: "['我喜欢自然语言处理', 'สวัสดีชาวโลก'].map((text) => text.split(/\\s+/).length)", gives: [1, 1] },
    right: { lang: 'js', code: "const countWords = (text) => [...new Intl.Segmenter(undefined, { granularity: 'word' }).segment(text)].filter((part) => part.isWordLike).length;", expr: "['我喜欢自然语言处理', 'สวัสดีชาวโลก', 'Привет, мир'].map(countWords)", gives: [5, 3, 2], note: 'Python has no segmenter in the standard library: use PyICU, or count characters for these scripts.' },
  },
  {
    id: 'sentence-split', topic: 'Words and sentences',
    claim: 'Splitting sentences at `[.!?]` and a space misses `。`, `！`, `？` and the Hindi `।`. The variant that looks for a capital with `(?=[A-Z])` never splits Russian or Greek. Chunkers for RAG and speech then get one endless sentence.',
    wrong: [
      { lang: 'js', expr: "['你好。今天很好！', 'यह एक है। यह दो है।'].map((text) => text.split(/(?<=[.!?])\\s+/).length)", gives: [1, 1] },
      { lang: 'js', expr: "'Привет. Как дела?'.split(/(?<=[.!?])\\s+(?=[A-Z])/).length", gives: 1 },
    ],
    right: { lang: 'js', code: "const sentences = (text) => [...new Intl.Segmenter(undefined, { granularity: 'sentence' }).segment(text)].map((part) => part.segment.trim());", expr: "['你好。今天很好！', 'यह एक है। यह दो है।'].map(sentences)", gives: [['你好。', '今天很好！'], ['यह एक है।', 'यह दो है।']] },
  },
  {
    id: 'wordcloud-hindi', topic: 'Words and sentences', pip: ['wordcloud'],
    claim: '`wordcloud` cuts Hindi into single letters and takes a Chinese sentence as one word.',
    wrong: { lang: 'py', code: 'from wordcloud import WordCloud', expr: "[sorted(WordCloud().process_text(t)) for t in ('हिन्दी में', '我喜欢自然语言处理')]", gives: [['द', 'न', 'म', 'ह'], ['我喜欢自然语言处理']] },
    right: { lang: 'py', code: 'from wordcloud import WordCloud', expr: "sorted(WordCloud(regexp=r'\\S+').process_text('हिन्दी में'))", gives: ['में', 'हिन्दी'], note: 'For Chinese and Japanese segment first (jieba, fugashi) and call `generate_from_frequencies`. A font with these letters is needed too.' },
  },
  {
    id: 'rouge-zero', topic: 'Metrics and machine learning', pip: ['rouge-score'],
    claim: '`rouge_score` keeps only a-z and 0-9. Two identical Russian, Hindi or Chinese texts score 0.0, and two different ones with the same Latin word score 1.0.',
    wrong: { lang: 'py', code: "from rouge_score import rouge_scorer\nscorer = rouge_scorer.RougeScorer(['rouge1'])\nscore = lambda a, b: scorer.score(a, b)['rouge1'].fmeasure", expr: "[score('кот сидит дома', 'кот сидит дома'), score('यह एक परीक्षण है', 'यह एक परीक्षण है'), score('GPT-4 вышла', 'GPT-4 не работает')]", gives: [0, 0, 1] },
    right: { lang: 'py', code: `from rouge_score import rouge_scorer\n${PY_WORDS}\nclass Words:\n    def tokenize(self, text): return words(text.casefold())\nscorer = rouge_scorer.RougeScorer(['rouge1'], tokenizer=Words())\nscore = lambda a, b: scorer.score(a, b)['rouge1'].fmeasure`, expr: "[score('кот сидит дома', 'кот сидит дома'), score('यह एक परीक्षण है', 'यह एक परीक्षण है'), score('GPT-4 вышла', 'GPT-4 не работает') < 1]", gives: [1, 1, true] },
  },
  {
    id: 'bleu-chinese', topic: 'Metrics and machine learning', pip: ['sacrebleu'],
    claim: 'sacreBLEU with its default tokenizer gives 0 to a Chinese or Japanese sentence with one wrong character, because the whole sentence is one token.',
    wrong: { lang: 'py', code: 'import sacrebleu', expr: "round(sacrebleu.sentence_bleu('我喜欢自然语言处理课程', ['我喜欢自然语言处理课本']).score)", gives: 0 },
    right: { lang: 'py', code: 'import sacrebleu', expr: "[round(sacrebleu.sentence_bleu('我喜欢自然语言处理课程', ['我喜欢自然语言处理课本'], tokenize='zh').score) > 80, round(sacrebleu.sentence_chrf('私は日本語を勉強しています', ['私は日本語を勉強していました']).score) > 80]", gives: [true, true], note: 'chrF needs no tokenizer. For Japanese and Korean there are `ja-mecab` and `ko-mecab` with extra packages.' },
  },
  {
    id: 'wer-chinese', topic: 'Metrics and machine learning', pip: ['jiwer'],
    claim: 'Word error rate of Chinese, Japanese and Thai speech recognition is 1.0 for a single wrong character.',
    wrong: { lang: 'py', code: 'import jiwer', expr: "jiwer.wer('我喜欢自然语言处理课程', '我喜欢自然语言处理课本')", gives: 1 },
    right: { lang: 'py', code: 'import jiwer', expr: "round(jiwer.cer('我喜欢自然语言处理课程', '我喜欢自然语言处理课本'), 2)", gives: 0.09, note: 'Report the character error rate for these languages.' },
  },
  {
    id: 'sklearn-hindi', topic: 'Metrics and machine learning', pip: ['scikit-learn'],
    claim: '`CountVectorizer` and `TfidfVectorizer` cut Hindi at the vowel signs and drop pieces of one letter: most of the text disappears. A Chinese sentence is one feature.',
    wrong: { lang: 'py', code: 'from sklearn.feature_extraction.text import CountVectorizer', expr: "[sorted(CountVectorizer().fit([t]).vocabulary_) for t in ('हिन्दी में लिखना', '我喜欢自然语言处理')]", gives: [['खन'], ['我喜欢自然语言处理']] },
    right: { lang: 'py', code: `from sklearn.feature_extraction.text import CountVectorizer\n${PY_WORDS}`, expr: "[sorted(CountVectorizer(tokenizer=words, token_pattern=None).fit(['हिन्दी में लिखना']).vocabulary_), len(CountVectorizer(analyzer='char', ngram_range=(2, 2)).fit(['我喜欢自然语言处理']).vocabulary_)]", gives: [['में', 'लिखना', 'हिन्दी'], 8], note: 'Character n-grams (`analyzer="char"`) work without a segmenter.' },
  },
  {
    id: 'strip-accents-damage', topic: 'Search',
    claim: 'Removing accents with NFD changes letters that are not accented letters: Russian `й` becomes `и`, Hindi loses its vowels. And `ł`, `ø`, `đ` stay as they are.',
    wrong: { lang: 'js', expr: "['мой', 'हिन्दी', 'Łódź'].map((text) => text.normalize('NFD').replace(/\\p{M}/gu, ''))", gives: ['мои', 'हनद', 'Łodz'] },
    right: { lang: 'js', code: "const plain = (text) => text.normalize('NFD').replace(/(\\p{Script=Latin})\\p{M}+/gu, '$1').normalize('NFC');", expr: "['мой', 'हिन्दी', 'café'].map(plain)", gives: ['мой', 'हिन्दी', 'cafe'], note: 'Use it only for a search key, never for text that is shown. Compare with `new Intl.Collator(lang, { sensitivity: "base" })` when you need no key. The same happens with `strip_accents="unicode"` in scikit-learn.' },
  },
  {
    id: 'lunr-empty', topic: 'Search', npm: ['lunr'],
    claim: 'lunr removes every non-ASCII letter at the ends of a word. A search in Russian, Greek or Hindi returns nothing.',
    wrong: { lang: 'js', code: "const lunr = require('lunr');\nconst index = lunr(function () { this.ref('id'); this.field('text'); this.add({ id: 1, text: 'Привет мир' }); });", expr: "index.search('привет').length", gives: 0 },
    right: { lang: 'js', code: "const lunr = require('lunr');\nconst index = lunr(function () { this.pipeline.remove(lunr.trimmer); this.ref('id'); this.field('text'); this.add({ id: 1, text: 'Привет мир' }); });", expr: "index.search('привет').length", gives: 1, note: 'Then remove punctuation yourself. Chinese, Japanese and Thai need a tokenizer: see the project [anytoken](https://github.com/cacawaca/anytoken).' },
  },
];
