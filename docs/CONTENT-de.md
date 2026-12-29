# German A1–B1 grammar: guide for writers

You write the article and the exercise bank of the topics of **one batch** of
[src/content/de/syllabus.json](../src/content/de/syllabus.json) (batches 0–5 are A1, 6–10 are A2,
11–15 are B1). Read this file, then the «Grammar content»,
«Exercises» and «Conventions» sections of [CLAUDE.md](../CLAUDE.md), then the four finished exemplars
(A1; an A2 or B1 topic has the same layout). For an A2 or B1 topic also read the earlier articles its `scope` names.
For B1 also look at a finished A2 topic of the same kind: `praeteritum-common-verbs` (verb forms),
`relative-clauses` or `weil-clauses` (clauses), `adjective-endings-definite` (endings), `als-wenn-wann` (short).

| Kind | Article | Bank |
| --- | --- | --- |
| verb forms | `src/content/de/grammar/sein-haben.md` | `src/content/de/exercises/sein-haben.json` |
| case | `…/grammar/accusative.md` | `…/exercises/accusative.json` |
| word order | `…/grammar/separable-verbs.md` | `…/exercises/separable-verbs.json` |
| short «X чи Y» | `…/grammar/kennen-wissen.md` | `…/exercises/kennen-wissen.json` |

Match their depth, tone and layout. UI and explanations are Ukrainian; every example is German.

## 1. Your files

- For each slug of your batch: `src/content/de/grammar/<slug>.md` and `src/content/de/exercises/<slug>.json`.
  Nothing else. Do not edit the syllabus, `route.json`, other batches, the exemplars or code. If the plan of a
  topic looks wrong (scope, title), keep to it and say so in your report.
- The topic's `scope` in the syllabus says what the article covers and what it leaves to another article or to a
  later level (A1 topics: to A2; A2 topics: to B1; B1 topics: to B2). A topic that continues one of a lower level
  recalls it in a line or two with a cross-reference and teaches what is new. For B1 this matters most: «Продовження «…»»
  in a `scope` means the learner has read that article, so do not print its tables again unless the `scope` asks for a
  summary. «Упізнавати» means one or two examples and no typed question on that form; «згадка» is one line;
  «ні» stays out.
  Stay inside it; mention a neighbouring topic in one line with a cross-reference instead of teaching it.
- Line endings CRLF (the repo uses them for content). Banks: 2-space JSON, as in the exemplars.

## 2. Article

Front matter, one `key: value` per line; list values are split on commas:

```
---
title: <exactly the syllabus title>
category: <exactly the syllabus category>
levels: [A1]            ← A2 topics: levels: [A2]; B1 topics: levels: [B1]; short «X чи Y» topics: levels: []
aliases: [<every syllabus alias>, <more if useful, no commas inside one alias>]
tags: [<German forms and Ukrainian search words; start from the syllabus tags>]
---
```

Body, in this order:

1. An intro paragraph (2–4 sentences): what the form is for, how it differs from Ukrainian, the one key example.
2. 3–6 body sections `## …`: forms (a table), uses, questions and negation, contrasts. Name sections with the German
   words they explain (`## Wo? — Dativ`, `## Kein замість ein`): «Правило» in the quiz opens the section that shares
   the most words with the explanation (`why`) and the answer of the question (`lib/ruleFinder.ts`).
3. `## Як вибрати` — 3–6 numbered steps that pick the right form.
4. `## Пастки перекладу` — 3–6 bullets: where the Ukrainian sentence leads to a wrong German one.
5. `## Типові помилки` — last section, 7–12 lines (short topics 4–7):
   `- ✗ *wrong sentence* → ✓ *right sentence*`, optionally `/ *another right sentence*` and a short note in brackets.

Length: 650–1400 words for an A1 topic (exemplars 775–870), 700–1500 for an A2 or B1 topic, 300–700 for a short one
(of any level). Only `##` headings.

Formatting:

- German in `*italics*`, the form being taught in `**bold**` inside it: `*Ich **habe** einen Bruder.*`
  Translation after « — »: `- *Er **ist** Lehrer.* — Він учитель.`
- Tables for paradigms (person × form, Nominativ × Akkusativ). Keep tables narrow (2–4 columns).
- Bold the whole word, never between a letter and an apostrophe (`geht**'s**` does not render).
- Put the full stop inside a closing italic span when it ends in bold: `*Ich stehe um sieben **auf**.*`

### Cross-references

Write `«Exact title»` (or an alias) of another syllabus topic after a cue, as the exemplars do:
`Докладніше — «Заперечення: nicht і kein».`, `(див. «Dativ: основи (dem, einem, mit dem Bus)»)`,
`— у «Präteritum: war і hatte»`. The build turns it into a link once that article exists; until then it is plain
text, and the checker lists it as a «link to a planned article». A title that matches nothing is an error. Other
«…» in the text are ordinary Ukrainian quotes («Я студент») and are left alone, so never write a reference without
a cue.

## 3. Exercise bank

`{ "questions": [ … ] }`, **22–26 questions** at every level: about half `choice`, at least 5 `fill`, at least 3 (better 4–5)
`order`. Ids are `<slug>-1`, `<slug>-2`, … unique in the bank and never renumbered later (the answer log and the
placement test refer to them; the test finds the topic by cutting `-<number>` off the id). «Знайди помилку» questions
are generated from `## Типові помилки`; do not write them in JSON.

```json
{ "id": "dative-1", "type": "choice", "q": "Ich fahre mit ___ Bus.", "options": ["dem", "den", "der", "das"], "answer": 0,
  "why": "Після *mit* завжди Dativ; *der Bus* → *dem Bus*. *den* — Akkusativ, *der* тут був би жіночий рід, *das* — Nominativ середнього роду." }
{ "id": "present-tense-9", "type": "fill", "q": "Du ___ (arbeiten) zu viel.", "answer": ["arbeitest"],
  "why": "Основа на *-t* отримує *-e-* перед *-st*: *du arbeitest*." }
{ "id": "w-questions-7", "type": "fill", "q": "___ wohnst du? — In Lwiw.", "answer": ["Wo"], "hint": "(де?)",
  "why": "Питаємо про місце — *wo?*; *wohin?* — куди, *woher?* — звідки." }
{ "id": "spelling-capitals-4", "type": "fill", "q": "Wir gehen über die ___.", "answer": ["Straße"], "strict": true, "hint": "(вулиця)",
  "why": "Після довгого *a* — *ß*: *Straße*. Тут рахується саме написання, тому *Strasse* не зараховано." }
{ "id": "verb-second-20", "type": "order", "words": ["Morgen", "fahre", "ich", "nach", "Berlin"],
  "answer": ["Morgen fahre ich nach Berlin", "Ich fahre morgen nach Berlin"], "hint": "Завтра я їду до Берліна.",
  "why": "Дієслово — на другому місці; з *Morgen* на початку підмет іде після дієслова." }
```

- `choice`: 3–4 options, exactly one right in context; the options are shuffled on screen, so never «обидва»,
  «усі варіанти» or a reference to a position. A question without a gap is fine (`"q": "Оберіть правильне речення."`).
- `fill`: `q` has `___` (one gap). The base verb goes in brackets in `q` (`___ (fahren)`), any other cue in `hint`
  (`(der Bus; неозначений артикль)`, `(вона)`, `(kennen чи wissen?)`).
- `order`: `words` are the tiles in the sentence's order, punctuation left out (a comma inside the sentence may be
  written in an answer: `"Ich weiß nicht, wo er wohnt"`). Every answer is built from exactly these words.
  `hint` is the Ukrainian sentence. No final punctuation in answers.

### Explanations (`why`)

Ukrainian, 1–3 sentences: the rule, why this answer fits *this* sentence, and for `choice` why the tempting wrong
options fail. German in `*italics*`. Compare with Ukrainian where it helps (case endings vs German articles, verb
position, gender that differs: *das Mädchen*). Mention accepted alternatives.

### One right answer, or all of them

German is stricter here than English because word order is free and gender and case multiply forms.

- **Order.** The verb is fixed (second place, or first in a question), but the first place can hold the subject,
  a time, a place or an object, and a known object may stand before or after a time word. List **every natural
  order** (see `accusative-24`: four), or build the sentence so only one exists: a question, a short sentence
  without a time word, a fixed frame. Do not list orders that are grammatical but odd without context.
- **Choice distractors must be wrong, not just less usual.** Check that no distractor makes another valid sentence:
  *Ruf mich auf* (call on me in class), *Ich stehe an* (I queue), *Anna und Tom sind zwei Kinder* are all correct
  German. Prefix verbs are productive: test a distractor prefix with the verb before using it.
- **B1 connectors and clauses.** Several often fit: *da* / *weil*, *seit* / *seitdem*, *damit* / *um … zu*,
  *desto* / *umso*, *statt* / *anstatt*, *wo* / *in dem*, *würde kommen* / *käme*,
  *sowohl … als auch* / *nicht nur … sondern auch*. In a `choice` put only one of such a pair among the options (*sodass* / *deshalb* or *obwohl* / *trotzdem* are fine: the verb position decides); in a
  `fill` list both or give a cue. A main and a subordinate clause can change places (*Ich komme, wenn …* / *Wenn …, komme
  ich*): in an `order` question list both orders if the tiles allow them, or pick a sentence where only one works
  (*sodass*, a question).
- **`sie` / `Sie`.** Without a cue *sie* may be «вона», «вони» or «Ви»: add `hint` `(вона)`, `(вони)`, `(ви, ввічливо)`
  or make the verb form decide (*sie hat* = вона).
- **Fill gaps where several forms fit** (*kein* / *nicht*, *möchte* / *will*, *in* / *nach*) get a cue, or list all.
- **Mistake pairs** must be wrong in any context. *Er ist nicht Arzt* is correct with *sondern*; *Hast du Zeit heute?*
  is common speech. At B1 beware of *wegen* + Dativ and
  *brauchen* without *zu* (colloquial), Futur I for a plan (correct, only heavier), Perfekt for Präteritum. Pick the clear-cut ones, add words that rule out the right reading, and put other natural
  corrections after ` / `. Regional or colloquial forms get a note (`(розмовне)`, `(австрійське)`) or stay out.

## 4. What the quiz engine does with German

- **Typed answers** (`fill`, «Знайди помилку») are compared ignoring case, extra spaces and `. , ! ? ; :`.
  `ae oe ue ss` for `ä ö ü ß` count as right **with a remark** (the learner may lack the keys); `fahrt` for `fährt`
  is wrong. A character bar (ä ö ü ß) sits above the input.
- **`"strict": true`** (fill only): the answer must be spelled exactly — capitals, umlauts and ß. Use it only when
  that spelling is the point (*Sie* vs *sie*, *Straße* in a spelling topic, a capital noun in the capitals topic).
  A strict gap at the start of a sentence would demand a capital: avoid that unless the capital is the point. An
  answer that is right except for spelling gets «Неправильно» and a remark that spelling counts here.
- **Apostrophe contractions are not expanded**: *geht's* ≠ *geht es*, *gibt's* ≠ *gibt es*. Avoid them in answers,
  or list both forms. *im, ins, am, zum, zur, beim, vom* are ordinary words: if *in dem* is also natural, list it.
- **«Знайди помилку»** is generated from each `- ✗ … → ✓ …` line. It is **skipped** when: the two sentences differ only
  in a capital, in `ß`/`ss` or in `ä`/`ae` (the typed check could not tell them apart), only in punctuation; the
  wrong sentence is one word; a span has `…` or `/`; the note says BrE, AmE, розмовн, формальн, застар, регіон, австр,
  швейц or південн. Skipped lines still show in the article. The checker warns about each skipped line: rewrite it
  (a capitalisation mistake can still be a choice question) unless the note is on purpose.
- **Order tiles** are compared case-insensitively, so the capital of the first tile is a hint and *Sie* / *sie* on a
  tile cannot be tested. Nouns are capitalised anyway.
- **No speech** in articles or quizzes (for any language). Examples are read only on the vocabulary pages.
- After the answer the quiz shows the other accepted answers («Також правильно») and lets the learner count an
  unrecognised `fill` / `order` answer as right — but not in the placement test, and not for a strict gap.

## 5. Language

- Standard German of Germany, new orthography (*dass, muss, Fluss, Straße, weiß*). No Austrian or Swiss forms.
- **Vocabulary of the topic's level only.** A1: family, food, home, city, transport, work, school, weather, time,
  hobbies, shopping. A2 (A1–A2 words): also health, travel, services, media, feelings, plans, everyday office and
  neighbours. A word beyond the level gets a translation in brackets the first time: *die Ampel (світлофор)*.
  B1 (A1–B1 words): also job applications and training, environment, news, media and the internet, consumer matters,
  society, relationships, opinions and arguments. No B2 abstractions, idioms or officialese; new grammar goes with easy words.
- Sentences short and natural, the kind a learner of the level hears (B1: usually up to 15 words, two clauses at most). An A2 article uses the grammar of A1 and of
  earlier A2 batches freely, a B1 article that of A1, A2 and earlier B1 batches; a form of a later batch only where it is unavoidable. Names: Anna, Tom, Lukas, Lea, Max, Olena, Oleh,
  Herr Weber, Frau Klein. Cities: Berlin, München, Hamburg, Köln, Wien, Kyjiw, Lwiw.
- **When you are not sure a form is correct, choose another example.** Do not guess gender, plural or a Partizip.
- **Original content only.** Goethe and telc lists (A1, A2, B1) and textbooks may tell you what a level covers; never copy their wording,
  tables or examples.
- Ukrainian: plain, second person plural («оберіть», «зверніть увагу»), terms as in the exemplars (Nominativ,
  Akkusativ, Dativ, Partizip II, Präsens, Perfekt stay German; «підмет», «додаток», «рід», «відмінок»).

## 6. Self-check before you finish

- [ ] Title, category, levels and all aliases copied exactly from the syllabus.
- [ ] Sections: intro, 3–6 body sections, `## Як вибрати`, `## Пастки перекладу`, `## Типові помилки` last.
- [ ] Every «…» after a cue is a syllabus title or alias; the checker reports no unresolved reference.
- [ ] 22–26 questions, ids `<slug>-N`, ≥ 8 choice, ≥ 5 fill, ≥ 3 order.
- [ ] Each choice: exactly one option right; each distractor checked as a full sentence.
- [ ] Each fill: one gap, a cue where several forms fit, `strict` only where spelling is the point.
- [ ] Each order: every natural order listed; nothing odd listed.
- [ ] Each mistake pair wrong in any context and generated (no «skipped» warning without a reason).
- [ ] Every `why` explains this sentence and the tempting wrong option; English nowhere.
- [ ] German re-read once only for correctness: gender, case ending, verb ending, verb position, umlaut, ß/ss.
- [ ] B1: nothing of the earlier article the `scope` continues is taught again; interchangeable connectors are not both options.
- [ ] Topic stays inside its `scope`; material of a later level only mentioned (A1 topics: A2; A2 topics: B1; B1 topics: B2).

## 7. Validate

```bash
node scripts/check-content.ts de --batch <N>      # your batch: every topic must be ✓ (or ! with a reason)
node scripts/check-content.ts de --only <slug>    # one topic while writing
npm run build                                      # no "[de] Invalid exercise skipped" warnings
```

The checker uses the build's own parsers. It reports missing files, front matter that differs from the syllabus,
missing or misplaced sections, unresolved cross-references, question count and mix, duplicate or badly formed ids,
`choice` answers out of range, `fill` without `___`, `order` answers not built from the tiles, mistake lines the
generator skips, non-CRLF files and route problems. Errors (✗) make it exit with 1; warnings (!) do not; lines with
«·» are information. Topics of other batches show as «missing» when you check the whole language: that is expected.

If you open the app to look at your topic, use `npx vite --port 5180` (5173 and 5174 are used by others), then
`http://localhost:5180/lexo/?mock=1`, run `localStorage.setItem('lexo.lang','de')` in the console and reload, and
stop the server when done. The German Grammar page lists only the written topics. German pages have the language in
the address (`#/de/grammar`, `#/de/reading/<slug>`); an old `#/grammar` address opens English.

## 8. Placement test, contrast pairs, reading texts

These come after the topics of a level and are checked by `node scripts/check-content.ts de` (whole language
only, not with `--batch` / `--only`).

- **`placement.json`** lists question ids per level (`{ "A1": [...], "A2": [...], "B1": [...] }`). The test asks 6 questions per level, one per
  topic, 5 right to pass, and offers no «Мій варіант теж правильний». So a listed question is a `choice` or `fill` with
  a gap, of a topic of that level, **not `strict`**, and has exactly one right answer with no cue needed beyond its own
  `hint`. A level needs ids from at least 6 topics; give 1–2 per topic from 15–20 core topics so blocks vary.
  **Ids are referenced, never renumber them.** If a reviewer changes a listed question so that it no longer fits
  (several right answers, strict), replace its id here. The `"A2"` list takes ids of A2 topics only, the `"B1"` list
  ids of B1 topics only (short topics have no level and stay out). For B1 prefer gaps where the form decides (the verb
  after *obwohl* / *trotzdem*, *worden* / *geworden*, *dem* / *denen* / *dessen*, *hätte* / *hatte*) over gaps where several
  connectors fit. The test and the Grammar page say by themselves which levels it checks (`testIsPartial` in
  lib/learningPath.ts).
- **`pairs.json`** lists two-topic pairs that Ukrainian speakers confuse (`[["accusative", "dative"], …]`). Both slugs
  need an article and a bank; a confusion inside one topic (nicht / kein) is not a pair. The session alternates the
  two topics with the topic name hidden.
- **Reading texts** `src/content/de/reading/<slug>.md`, format at the top of `src/lib/content/reading.ts`, like the
  English ones:
  - A1: 90–160 words, A2: 140–230 words, B1: 220–320 words; the list sorts a level by length, so a harder text should also be a longer one. Original
    everyday German, words of the level (A2: A1–A2 words, B1: A1–B1 words); a word beyond it goes into the glossary. Dialogue in „…“ quotes.
    B1 texts may also be a short report, a forum post, a letter or an opinion with arguments for and against, told in
    Präteritum where it is written narrative; `level: B1` in the front matter, and the grammar notes point to B1 topics.
  - `## Слова`: a noun **with its article** (`- der Bahnhof — вокзал`): the article is kept apart, the noun is found in
    any form of the text (*zum Bahnhof*) and saved to the dictionary with its gender. A plural-only noun is written
    without an article (`- Eltern — батьки (тільки множина)`), or it would be saved as feminine. A verb or a noun whose
    form in the text is not the dictionary form gets the form in brackets (`- kosten [kostet]`, `- der Kunde [Kunden]`):
    German endings are guessed cautiously and a missed form is not underlined. A separable verb lists its conjugated
    part only (`- aufstehen [steht]`), because a phrase is underlined only when its words stand next to each other.
    The checker reports a word that would not be underlined.
  - `## Граматика`: 3–4 lines, `slug — *sentence copied from the text* — пояснення`, the form in *italics*.
  - `## Запитання`: 4–5 questions **in German** at the text's level (the text's own words), options short, exactly one `+`,
    explanations in Ukrainian quoting the sentence of the text and saying why the tempting option is wrong; never
    «перший варіант», since options are shuffled.

## B2 (batches 16–20)

Everything above holds; a B2 topic has `levels: [B2]` and the same layout. What differs:

- **Read first:** the B1 articles your `scope` names (with their banks) and one finished B1 topic of the same kind. A B2 topic
  that continues a B1 one recalls it in a line or two with a cross-reference and teaches only what is new.
- **Length:** 800–1600 words for a B2 topic, 300–700 for a short one; 22–26 questions as before.
- **Scope:** material of C1 is only mentioned. Register matters at B2: say where a form is written, formal, colloquial or
  regional, and give a form that is only informal or regional a note in the mistakes section (which keeps it out of the quiz).
- **Language:** words of A1–B2 (Goethe / telc B2 range): work, studies, society, media, environment, science and technology in everyday
  terms, opinions and arguments. No literary, legal or narrowly technical words. Sentences as a B2 learner reads them in a
  newspaper or hears in a discussion: up to about 20 words, three clauses at most. The grammar of all earlier levels and
  earlier B2 batches is used freely.
- **One right answer:** at B2 many gaps allow two forms (Konjunktiv I or II in reported speech, *indem* / *dadurch, dass*, *obwohl* / *obgleich*, Passiv or a Passiv alternative). Give a gap only where the context leaves one, list every
  accepted form in `answer`, and never offer two acceptable forms as options of one `choice` question.
- **Explanations** stay in plain Ukrainian: a B2 topic is harder, its wording must not be.
- **Placement `"B2"`:** 30–36 ids of B2 topics only, 1–2 per topic, from at least 15 topics; gap questions with one right
  answer, never `strict`.
- **Pairs:** 8–12 new pairs of topics that are confused, at least half of them B2 with B2 or B2 with its B1 predecessor.
- **Reading:** nine texts, `level: B2`, 300–420 words: an article, a report, an opinion piece with arguments, a formal letter
  or e-mail, an interview, a review. 14–18 glossary entries, 5 questions (at least two about what the text implies: a reason,
  an attitude, a conclusion), 4 grammar notes, at least three of them to B2 topics; together the nine texts should cover most
  B2 topics.

## C1 (batches 21–25)

Everything above holds, the B2 section included; a C1 topic has `levels: [C1]` and the same layout. What differs:

- **Read first:** the B2 (and B1) articles your `scope` names, with their banks, and one finished B2 topic of the same kind. Almost
  every C1 topic continues a B2 one: recall it in a line or two with a cross-reference, do not print its tables or word lists again,
  and do not reuse its example sentences.
- **Length:** 900–1600 words for a C1 topic, 300–700 for a short one; 22–26 questions as before, 7–12 mistake lines (short: 4–7).
- **Scope:** C1 is about choice: which of several correct forms fits this text, this reader and this degree of certainty. Say for every
  form whether it is neutral, written, official, literary, colloquial or regional, and whether the learner should use it or only
  recognise it. Material of C2 (literary archaisms, dialect, legal language) is at most one line.
- **Language:** words of A1–C1 (Goethe / telc C1 range): academic and professional life, politics and society, economy, culture, science,
  law and administration in general terms. A technical, official or literary word gets a translation in brackets the first time.
  Sentences up to about 30 words where the topic needs them (extended attributes, nested clauses, official letters), otherwise as at
  B2; every table and every first example of a form stays short. The grammar of all earlier levels and earlier C1 batches is used
  freely. Names of institutions, studies, authors and news events are invented.
- **Mistake lines** (`✗ → ✓`) hold only what is ungrammatical, or means something else than the sentence plainly intends, in every
  register and in all of the standard language. A sentence that is only heavy, too formal, too colloquial, old-fashioned or repetitive is
  not a mistake: show it in the body as a pair «важче — краще» or in a table, without ✗. If Duden lists both forms, or you are not sure
  that it rejects one, the line stays out.
- **Register notes:** a line about a form that is right only in some register or country gets one of the notes that keep it out of the
  quiz: `(розмовне)`, `(формальне)`, `(застаріле)`, `(регіональне)`, `(австр.)`, `(швейц.)`, `(південнонім.)`. Other wording
  («книжне», «канцелярит», «стилістично») does **not** keep it out. At least 7 lines of a topic (4 of a short one) must still go to the
  quiz, so noted lines come on top of them.
- **One right answer:** at C1 two forms are often both correct (*wenngleich* / *obgleich*, *dennoch* / *gleichwohl*, *von* / *durch*,
  Konjunktiv I or II, *binnen* + Dativ or Genitiv, *eine Reihe von … zeigt* / *zeigen*, *böte* / *würde bieten*). Ask for what grammar
  decides: verb position, case, preposition, the fixed verb of a phrase, the auxiliary, an ending. Never ask «which sounds better» or
  «which is more formal» between two correct sentences, unless the question names the register and only one option belongs to it. Put
  at most one of a group of synonyms among the options. In a `fill`, list every accepted form or fix the word with a cue.
- **Rebuilding tasks** (Nominalisierung, Verbalisierung, participle attribute ↔ clause) have many right results. Give the frame and
  leave one gap (*nachdem die Prüfung ___ (abschließen) worden war*), or a `choice` where the wrong options break grammar or change the
  meaning.
- **Order:** at most 10 tiles. Long C1 sentences have too many natural orders: use a frame that fixes the sentence (a subordinate
  clause, a fixed phrase, a question), or put a whole word group on one tile.
- **Punctuation** is ignored by the typed check and by «Знайди помилку»: explain a comma in the article, but no question may depend on it
  except a `choice` between whole sentences.
- **Explanations** stay in plain Ukrainian: name a German term (Funktionsverbgefüge, Satzadverb, Gerundivum) once, explain it in
  everyday words, then use it.
- **Placement `"C1"`:** 30–36 ids of C1 topics only, 1–2 per topic, from at least 15 topics; gap questions with one right answer,
  never `strict`. `regional-standard` and questions about style stay out.
- **Pairs:** 8–12 new pairs of topics that are confused, at least half of them C1 with C1 or C1 with its B2 predecessor.
- **Reading:** nine texts, `level: C1`, 380–520 words: a newspaper commentary, a popular-science article, an essay weighing two positions, a
  report with figures, an official letter and the reply to it, a talk, an interview, a review, a literary scene. 16–20 glossary
  entries, 5 questions (at least three about what the text implies: attitude, distance to a quoted opinion, the purpose of an example,
  a conclusion), 4 grammar notes, at least three of them to C1 topics; together the nine texts should cover most C1 topics.

## C2 (batches 26–28)

Everything above holds, the B2 and C1 sections included; a C2 topic has `levels: [C2]` and the same layout. What differs:

- **Read first:** the C1 (and B2) articles your `scope` names, with their banks, and one finished C1 topic of the same kind. Recall the
  earlier topic in a line or two with a cross-reference; do not print its tables or word lists again and do not reuse its example
  sentences. Read also the scopes of the other topics of your batch: neighbours share material, and the scope says who teaches what.
- **Length:** 900–1600 words for a C2 topic, 300–700 for a short one; 22–26 questions as before, 7–12 mistake lines (short: 4–7).
- **Scope:** C2 is about nuance and the edges of the standard: understand everything, choose precisely, know what a form does to the
  tone. Sort every form into one of three groups and say which: «вживайте» (living written or neutral German), «вживайте обережно»
  (elevated, ironic, legal: right only in its place), «лише впізнавайте» (archaic, dialect, very colloquial). A form of the third
  group is never asked for as typed production: ask for its meaning, its modern equivalent, its infinitive, its case or its subject.
  There is no later level to leave material to; what the scope does not name stays out or gets one line.
- **Language:** the whole general vocabulary of an educated reader: essay, fiction, law, history, science for the public. An archaic,
  legal, dialect or rare word gets a translation in brackets the first time. Sentences up to about 35 words where the topic needs them
  (contracts, essays, old prose), otherwise as at C1; every table and every first example of a form stays short. The grammar of all
  earlier levels and earlier C2 batches is used freely.
- **Sources:** examples are your own. A proverb, an idiom or a line of a classic in the public domain (an author who died more than 70 years
  ago) may be quoted, one short line at a time, exactly and with the author's name; no quotations from living or recent authors,
  songs, films or the press. Contracts, laws, institutions and people are invented; no paragraph numbers of real laws and no legal advice.
- **Mistake lines** (`✗ → ✓`) hold only what is ungrammatical, or plainly says something else than the sentence intends, in every register
  and in the whole standard language of Germany, Austria and Switzerland. Many C2 forms look wrong and are not: an old form
  (*im Hause*, *hülfe*), an elevated one, a regional one (*gedenken* + Dativ in Switzerland), a colloquial one (*Ich bin am Kochen*, *einzigste*), a rare word order (*Gelesen habe ich es
  nicht*). They never stand after ✗ without a note. Look every line up in Duden; if it lists both forms, or you are not sure, the line stays out.
  In `older-german` and `colloquial-dialect` the lines are forms nobody says or ever said. In `ambiguity` the sentence itself must rule out
  the other reading. In idioms and fixed pairs the wrong line breaks the case, the article or the fixed order, not the taste.
- **Register notes:** only the notes `(розмовне)`, `(формальне)`, `(застаріле)`, `(регіональне)`, `(австр.)`, `(швейц.)`, `(південнонім.)` keep a line out of the
  quiz; «книжне», «архаїчне», «діалектне», «високий стиль», «юридичне» do **not**. For an archaic form write `(застаріле)`, for a dialect
  one `(регіональне)`. At least 7 lines of a topic (4 of a short one) must still go to the quiz, so noted lines come on top of them.
- **One right answer:** at C2 variants are the rule (*hülfe* / *hälfe*, *als sei* / *als wäre*, *halt* / *eben*, *all diese* / *alle diese*, *sandte* /
  *sendete*). Ask for what grammar or the fixed wording decides: case, auxiliary, verb position, ending, the preposition or article of an
  idiom, the order of a pair. In a `fill`, list every accepted form or fix the word with a cue (`(однослівна форма Konjunktiv II)`). Put at most
  one of a group of synonyms among the options.
- **Questions about tone and meaning** (irony, particles, ambiguity, register) give the situation in one sentence and ask what the speaker
  means, what a word refers to, or which neutral word corresponds. The wrong options must contradict the situation. Never ask what sounds
  more beautiful, more literary or more natural. At least half of the bank of such a topic still tests form.
- **Prefixes and word-formation** are productive: put every distractor into the sentence and check that it makes no sensible German; do not
  invent words or resultative phrases, take only those a dictionary lists.
- **Order:** at most 10 tiles. Take a frame that fixes the sentence (a subordinate clause, an idiom, a fixed formula, an exclamation with
  *wie* / *was für ein*); for a fronted participle or a verb-first clause put the whole word group on one tile and list the neutral order too
  if the tiles allow it.
- **Punctuation** is ignored by the typed check and by «Знайди помилку», also in `parenthesis-punctuation`: its mistake lines and `fill`
  questions test word order and case around the inserted part; a dash, a colon or a comma is asked only in a `choice` between whole
  sentences of which one is right by rule.
- **Explanations** stay in plain Ukrainian: a term (Pertinenzdativ, Aktionsart, erlebte Rede, Zeugma) is named once, explained in everyday
  words, then used. Compare with Ukrainian where it has the same thing (free Dativ, verb aspect prefixes, *адже*, proverbs with another
  image): at C2 the parallel often helps more than the rule.
- **Placement `"C2"`:** 30–36 ids of C2 topics only, 1–2 per topic, from at least 15 topics; gap questions with one right answer, never
  `strict`. `older-german`, `colloquial-dialect`, `ambiguity` and `parenthesis-punctuation` stay out, and so do questions about tone.
- **Pairs:** 6–9 new pairs of topics that are confused, at least half of them C2 with C2 or C2 with its C1 or B2 predecessor (for example
  `genitive-verbs` with `elevated-verbs`, `aktionsart-prefixes` with `verb-families`, `verb-first-clauses` with `conditions-without-wenn`).
- **Reading:** nine texts, `level: C2`, 480–650 words: an essay, a feuilleton piece with irony, a literary scene with erlebte Rede, a short
  tale in an older style, a commented contract, a speech, a portrait or obituary, a dialogue with regional speech and its context, a
  popular essay about language. 16–20 glossary entries, 5 questions (at least three about what the text implies: irony, whose voice speaks,
  what an allusion or a repeated word does, what stays unsaid), 4 grammar notes, at least three of them to C2 topics; together the
  nine texts should cover most C2 topics.
