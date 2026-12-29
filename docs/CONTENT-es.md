# Spanish A1–B1 grammar: guide for writers

You write the article and the exercise bank of the topics of **one batch** of
[src/content/es/syllabus.json](../src/content/es/syllabus.json) (A1: batches 0–5, A2: batches 6–10,
B1: batches 11–15). Read this file, then the «Grammar content»,
«Exercises» and «Conventions» sections of [CLAUDE.md](../CLAUDE.md), then the four finished exemplars:

| Kind | Article | Bank |
| --- | --- | --- |
| verb forms | `src/content/es/grammar/present-regular.md` | `src/content/es/exercises/present-regular.json` |
| agreement | `…/grammar/adjective-agreement.md` | `…/exercises/adjective-agreement.json` |
| construction | `…/grammar/gustar.md` | `…/exercises/gustar.json` |
| short «X чи Y» | `…/grammar/ser-estar.md` | `…/exercises/ser-estar.json` |

For a B1 topic also read two A2 articles with their banks, `indefinido-imperfecto` and `subjuntivo-intro`: a contrast that
needs context, and the subjuntivo that most B1 topics build on.

Match their depth, tone and layout. UI and explanations are Ukrainian; every example is Spanish. The German guide
([docs/CONTENT-de.md](CONTENT-de.md)) was the model for this one: the format is the same, the language rules differ.

## 1. Your files

- For each slug of your batch: `src/content/es/grammar/<slug>.md` and `src/content/es/exercises/<slug>.json`.
  Nothing else. Do not edit the syllabus, `route.json`, other batches, the exemplars or code. If the plan of a
  topic looks wrong (scope, title), keep to it and say so in your report.
- The topic's `scope` in the syllabus says what the article covers and what it leaves to another article or to a
  later level (A2 for an A1 topic, B1 for an A2 one, B2 for a B1 one). An A2 or B1 topic that continues an earlier one
  says what is new («Продовження теми …», «Нове: …»): read the earlier article first and do not teach it again; one
  reminder line or a small table with a cross-reference is enough.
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
tags: [<Spanish forms and Ukrainian search words; start from the syllabus tags>]
---
```

Body, in this order:

1. An intro paragraph (2–4 sentences): what the form is for, how it differs from Ukrainian, the one key example.
2. 3–6 body sections `## …`: forms (a table), uses, questions and negation, contrasts. Name sections with the Spanish
   words they explain (`## Formas: gusta і gustan`, `## Ser: хто, який, звідки`): «Правило» in the quiz opens the
   section that shares the most words with the explanation (`why`) and the answer of the question (`lib/ruleFinder.ts`;
   Spanish subject pronouns and fillers such as *pero, también, hoy* are ignored there, articles and prepositions count).
3. `## Як вибрати` — 3–6 numbered steps that pick the right form.
4. `## Пастки перекладу` — 3–6 bullets: where the Ukrainian sentence leads to a wrong Spanish one.
5. `## Типові помилки` — last section, 7–12 lines (short topics 4–7):
   `- ✗ *wrong sentence* → ✓ *right sentence*`, optionally `/ *another right sentence*` and a short note in brackets.

Length: 650–1400 words for an A1 topic (exemplars 865–980), 700–1500 for an A2 or a B1 topic, 300–700 for a short one (ser-estar: 490). Only `##`
headings.

Formatting:

- Spanish in `*italics*`, the form being taught in `**bold**` inside it: `*Me **gusta** el café.*`
  Translation after « — »: `- *Mi padre **es** médico.* — Мій батько лікар.`
- Endings may be bolded inside a word in tables: `habl**o**`, `com**emos**`.
- Write `¿ ?` and `¡ !` in every Spanish question and exclamation, also inside italics: `*¿Dónde **vives**?*`.
- Tables for paradigms (person × form, gender × number). Keep tables narrow (2–4 columns).
- Put the full stop inside a closing italic span when it ends in bold: `*Me gusta la comida **española**.*`

### Cross-references

Write `«Exact title»` (or an alias) of another syllabus topic after a cue, as the exemplars do:
`Докладніше — «Estar: де і як».`, `(див. «Ser чи estar»)`, `— у «Рід іменників: el і la»`. The build turns it into a
link once that article exists; until then it is plain text, and the checker lists it as a «link to a planned article».
A title that matches nothing is an error. Other «…» in the text are ordinary Ukrainian quotes («Я студент») and are
left alone, so never write a reference without a cue.

## 3. Exercise bank

`{ "questions": [ … ] }`, **22–26 questions** at every level, short topics too: about half `choice`, at least 5 `fill`, at least 3 (better 4–5)
`order`. Ids are `<slug>-1`, `<slug>-2`, … unique in the bank and never renumbered later (the answer log and a future
placement test refer to them; the test finds the topic by cutting `-<number>` off the id). «Знайди помилку» questions
are generated from `## Типові помилки`; do not write them in JSON.

```json
{ "id": "a-de-1", "type": "choice", "q": "Esta tarde voy ___ cine.", "options": ["al", "a el", "en el", "del"], "answer": 0,
  "why": "Куди — *a*, а *a + el* завжди зливається в *al*: *voy al cine*. *a el* окремо не пишуть, *en el* — де, а не куди, *del* — звідки чи чий." }
{ "id": "tener-9", "type": "fill", "q": "Mi hija ___ (tener) seis años.", "answer": ["tiene"],
  "why": "Вік — через *tener*, не *ser*: *Mi hija tiene seis años.* З *ella* — *tiene*, з дифтонгом *ie*." }
{ "id": "question-words-7", "type": "fill", "q": "¿___ vives? — En Valencia.", "answer": ["Dónde"], "hint": "(де?)",
  "why": "Питаємо про місце — *dónde*; *adónde* — куди, *de dónde* — звідки. Питальне слово пишеться зі знаком наголосу." }
{ "id": "accents-spelling-4", "type": "fill", "q": "Yo soy de Sevilla. Y ___, ¿de dónde eres?", "answer": ["tú"], "strict": true, "hint": "(ти)",
  "why": "Займенник «ти» пишеться зі знаком наголосу — *tú*; *tu* без знака означає «твій». Тут рахується саме написання." }
{ "id": "adverbs-frequency-20", "type": "order", "words": ["Los", "domingos", "como", "con", "mis", "padres"],
  "answer": ["Los domingos como con mis padres", "Como con mis padres los domingos"], "hint": "По неділях я обідаю з батьками.",
  "why": "Часовий вираз *los domingos* може стояти на початку або в кінці; займенник *yo* не потрібен." }
```

- `choice`: 3–4 options, exactly one right in context; the options are shuffled on screen, so never «обидва»,
  «усі варіанти» or a reference to a position. A question without a gap is fine (`"q": "Оберіть правильне речення."`).
- `fill`: `q` has `___` (one gap). The base verb or adjective goes in brackets in `q` (`___ (vivir)`, `___ (negro)`), any
  other cue in `hint` (`(я)`, `(ser чи estar?)`, `(займенник)`, `(Вам, ввічливо)`).
- `order`: `words` are the tiles in the sentence's order, without punctuation and without `¿ ¡` (a comma inside the
  sentence may be written in an answer). Every answer is built from exactly these words. `hint` is the Ukrainian
  sentence. No final punctuation and no `¿ ¡` in answers.

### Explanations (`why`)

Ukrainian, 1–3 sentences: the rule, why this answer fits *this* sentence, and for `choice` why the tempting wrong
options fail. Spanish in `*italics*`. Compare with Ukrainian where it helps (gender that differs: *el piso*, *la leche*;
«мені подобається» = *me gusta*; «мені 20 років» = *tengo 20 años*). Mention accepted alternatives.

### One right answer, or all of them

Spanish is freer than it looks: the subject pronoun is usually dropped, the subject may follow the verb, time words
and the thing that is liked may move to the front. So:

- **Order.** List **every natural order** (`gustar-21`: *Me gusta mucho el café* / *El café me gusta mucho*;
  `present-regular-25`: *Los sábados no trabajo* / *No trabajo los sábados*), or build the sentence so only one exists:
  a short sentence without a time word, a fixed frame. Do not list orders that are grammatical but odd without context
  (*En un hotel trabaja mi hermano*).
- **Dropped subject.** A form of the third person is «він», «вона», «Ви» at once: *¿Dónde ___ ?* with *vive* and *vives*
  both fits. Name the subject in `q` (*Pablo, ¿dónde ___ tú?*) or in `hint` (`(я)`, `(ви, ввічливо)`).
- **Choice distractors must be wrong, not just less usual.** Check every distractor as a full sentence:
  *Pablo está muy simpático* (he is being nice today), *Hoy estamos a lunes*, *La sopa es fría* (a cold soup, such as
  gazpacho), *Lo veo / Le veo* (leísmo, accepted in Spain for a man), *A mis padres le gusta* (common in speech) are all
  possible Spanish. Prefer a context that rules the distractor out, or another distractor.
- **Spain vs Latin America.** The base is Spain: *vosotros*, *coger*, *el ordenador*, *pretérito perfecto* for today.
  A Latin American form is never a distractor that the learner must reject: *¿Ustedes hablan inglés?* is right in
  both, *Tú y Marta cocinan* is right in Latin America. If a gap could take the Latin American form, give a cue
  (`(ви — vosotros)`) or choose another sentence. Mention a Latin American form only where a learner must know it
  (*ustedes* for «ви», *seseo*, *indefinido* instead of *perfecto*), in one line.
- **Fill gaps where several forms fit** (*muy* / *mucho*, *ser* / *estar*, *tener que* / *hay que*, *por* / *para*,
  *gusta* / *encanta*) get a cue, or list all.
- **B1: two moods or two tenses are often both right.** Give a gap only where the context leaves one, and never offer
  the other as a wrong option when it only changes the nuance:
  - *aunque llueve / aunque llueva*, *quizás viene / quizás venga*, *busco un piso que tiene / que tenga*: add the
    context that decides (*No sé si lloverá, pero aunque ___…*), or choose a trigger with one mood (*puede que*,
    *a lo mejor*, *antes de que*, *no hay nadie que*).
  - *¿Crees que es / sea…?*, *después de que llegó / llegara*, *Te recomiendo probar / que pruebes*,
    *Dijo que está / estaba*, *Dijo que llegó / había llegado*: both are accepted; list both or do not ask.
  - Imperfecto de subjuntivo has two forms: a `fill` with *tuviera* also lists *tuviese* (the articles teach *-ra* only).
  - *sin embargo / no obstante*, *ya que / puesto que*, *el que / quien* after a preposition for people, *hacerse /
    volverse* with some adjectives: synonyms are never distractors of each other.
  - A past tense in a story needs its story: write 2–3 short sentences in `q`, not one bare sentence.
  - A `fill` of a verb names the infinitive in `q` and the subject; when the mood or tense is the point, the `hint` must not
    give it away, and when it is not the point, the `hint` names it (`(condicional)`).
- **Mistake pairs** must be wrong in any context. Pick the clear-cut ones, add words that rule out the right reading,
  and put other natural corrections after ` / `. A colloquial or regional form gets a note (`(розмовне)`,
  `(у Латинській Америці …)`, `(латиноамериканське)`) — such a line is shown in the article but gives no quiz question.

## 4. What the quiz engine does with Spanish

- **Typed answers** (`fill`, «Знайди помилку») are compared ignoring case, extra spaces, `. , ! ? ; :` and `¿ ¡`.
  A word typed **without its accent mark** (`donde` for `dónde`, `vivis` for `vivís`) or with `u` for `ü` counts as right
  **with a remark** (the learner may lack the keys) and the proper spelling is shown. **`ñ` is not folded**: `ano` for
  `año` is wrong. A character bar (á é í ó ú ñ ü ¿ ¡) sits above the input.
- So a missing accent never decides an answer. When the accent *is* the point — *tú / tu*, *él / el*, *sí / si*,
  *mí / mi*, *qué / que*, *está / esta*, *sé / se*, a written accent in the spelling topic — use `"strict": true` or a
  `choice` question. With `strict` the answer must be spelled exactly (accents, `ñ`, `ü` and also capitals; only spaces,
  punctuation and `¿ ¡` do not matter — so never put a strict gap at the start of a sentence, where it would demand a
  capital), an answer right except for the accent gets «Неправильно» and a remark that the accent mark counts here, and
  there is no «Мій варіант теж правильний». Use `strict` only there: in a *ser / estar* gap, *esta* for *está* is a
  spelling slip, not a grammar mistake, and the default remark is the right reaction.
- **«Знайди помилку»** is generated from each `- ✗ … → ✓ …` line. It is **skipped** when: the two sentences differ only
  in an accent mark or `ü` (`*¿Donde vives?* → *¿Dónde vives?*`: the typed check forgives exactly that difference), only
  in a capital, only in punctuation or `¿ ¡`; the wrong sentence is one word; a span has `…` or `/`; the note says
  розмовн, формальн, застар, регіон, латиноамер, Латинськ or Лат. Ам. Skipped lines still show in the article. The
  checker warns about each skipped line: rewrite it (an accent mistake can still be a `choice` or a strict `fill`)
  unless the note is on purpose. A pair that differs in `ñ` (*anos* → *años*) is generated.
- **Order tiles** are compared case-insensitively and without `¿ ¡`, so the capital of the first tile is a hint.
- **No speech** in articles or quizzes. Examples are read only on the vocabulary pages.
- After the answer the quiz shows the other accepted answers («Також правильно») and lets the learner count an
  unrecognised `fill` / `order` answer as right — but not in the placement test, and not for a strict gap.

## 5. Language

- **Spain Spanish (castellano peninsular), RAE spelling** (*solo* without an accent, *este / ese* without accents).
  *vosotros* forms are taught and used; *ustedes* is the polite plural and the Latin American «ви».
- **Vocabulary of the level only**: A1 topics use A1 words (family, food, home, city, transport, work, school, weather,
  time, hobbies, shopping), A2 topics A1–A2 words (also travel, health, clothes, services, plans, past events), B1 topics A1–B1
  words (also work and studies, media and internet, feelings and opinions, environment, housing, relationships, news;
  about the DELE B1 range, no literary, legal or technical words).
  A word beyond the level gets a translation in brackets the first time: *el ayuntamiento (мерія)*.
- Sentences short and natural, the kind an A1–A2 learner hears in Spain; at B1 two clauses are normal, three are too many,
  and the grammar beside the taught point stays at A1–A2. Names: Ana, Pablo, Marta, Juan, Lucía, Carlos,
  Olena, Oleh, el señor López, la señora García. Places: Madrid, Barcelona, Sevilla, Valencia, Málaga, Bilbao, México,
  Argentina, Ucrania. Ukrainian cities have two Spanish spellings in use (*Kiev / Kyiv*, *Leópolis / Lviv*): prefer
  *Ucrania* or a Spanish city in sentences.
- Watch the words that are false friends or differ from Latin America: *el piso* (квартира в Іспанії), *el coche*,
  *coger* (брати; in Latin America vulgar — avoid it), *el móvil*, *el ordenador*, *zumo*, *conducir*.
- **When you are not sure a form is correct, choose another example.** Do not guess gender (*el mapa, la mano*),
  a stem change, an irregular participle or a preposition.
- **Original content only.** Instituto Cervantes (Plan curricular) and DELE A1 / A2 / B1 lists may tell you what a level covers; never
  copy their wording, tables or examples, or those of textbooks.
- Ukrainian: plain, second person plural («оберіть», «зверніть увагу»), terms as in the exemplars (presente, gerundio,
  participio, pretérito perfecto stay Spanish; «підмет», «додаток», «рід», «число», «знак наголосу», «інфінітив»).

### Traps for Ukrainian speakers (use them in «Пастки перекладу» and in the distractors)

- One «бути» → *ser* / *estar* / *hay*; «мені 20 років» → *tengo 20 años*; «мені холодно» → *tengo frío*, «холодно»
  (погода) → *hace frío*.
- Gender that differs from Ukrainian (*el piso, el coche, la leche, el mapa, la foto*) — and the article is needed where
  Ukrainian has none (*Me gusta **el** café*, *el lunes*).
- «Мені подобається» → *me gusta* + a / *gustan* by the thing, not by the person.
- Double negation is normal, as in Ukrainian (*No veo a nadie*), but *nadie / nunca* before the verb take no *no*.
- The personal *a* before a person as object (*Veo **a** María*), which Ukrainian lacks.
- Adjective after the noun (*una casa blanca*); *muy* before adjectives, *mucho* after verbs and before nouns.
- «Ви» to one person → *usted* + third person; «ви» to several → *vosotros* in Spain, *ustedes* in Latin America.
- B1: «щоб» is *que* after a wish or a request (*Quiero **que** vengas*) and *para que* for a purpose; «що» never shows
  whether the subjuntivo is needed (*Me alegro de que **estés** aquí*, *Creo que **estás** cansado*).
- B1: «коли прийду», «поки не прийде» are future in Ukrainian, but *cuando llegue*, *hasta que llegue* in Spanish.
- B1: «якби я мав…, я б…» has «б» in both parts; after *si* never a condicional (*Si **tuviera** tiempo, **iría***).
- B1: Ukrainian does not shift tenses in reported speech (*Dijo que **estaba** cansado* — «сказав, що втомлений»).
- B1: «стати» → *ponerse, volverse, hacerse, quedarse, convertirse en*; «не сказавши» → *sin decir*, not a gerundio.
- Subject pronouns are not needed (*Hablo español*), and «я теж» after *gustar* is *a mí también*.

## 6. Self-check before you finish

- [ ] Title, category, levels and all aliases copied exactly from the syllabus.
- [ ] Sections: intro, 3–6 body sections, `## Як вибрати`, `## Пастки перекладу`, `## Типові помилки` last.
- [ ] Every «…» after a cue is a syllabus title or alias; the checker reports no unresolved reference.
- [ ] 22–26 questions, ids `<slug>-N`, ≥ 8 choice, ≥ 5 fill, ≥ 3 order.
- [ ] Each choice: exactly one option right; each distractor checked as a full sentence, also in Latin America.
- [ ] Each fill: one gap, a cue where several forms fit or the subject is dropped, `strict` only where the accent is the point.
- [ ] Each order: every natural order listed; nothing odd listed; no `¿ ¡` or punctuation on tiles.
- [ ] Each mistake pair wrong in any context, not an accent-only difference, and generated (no «skipped» warning without a reason).
- [ ] Every `why` explains this sentence and the tempting wrong option; English nowhere.
- [ ] Spanish re-read once only for correctness: gender and agreement, verb ending and stem change, accent marks,
      `¿ ¡`, articles, *ser / estar*, prepositions (*a, de, en*), *al / del*.
- [ ] Topic stays inside its `scope`; material of a later level only mentioned (A1 topic: A2 material; A2 topic: B1 material; B1 topic: B2 material).
- [ ] B1: each mood or tense question has a context that leaves one form; accepted doubles are listed or not asked.

## 7. Validate

```bash
node scripts/check-content.ts es --batch <N>      # your batch: every topic must be ✓ (or ! with a reason)
node scripts/check-content.ts es --only <slug>    # one topic while writing
npm run build                                      # no "[es] Invalid exercise skipped" warnings
```

The checker uses the build's own parsers. It reports missing files, front matter that differs from the syllabus,
missing or misplaced sections, unresolved cross-references, question count and mix, duplicate or badly formed ids,
`choice` answers out of range, `fill` without `___`, `order` answers not built from the tiles, punctuation or `¿ ¡` on
tiles, mistake lines the generator skips, non-CRLF files and route problems. Errors (✗) make it exit with 1; warnings
(!) do not; lines with «·» are information. Topics of other batches show as «missing» when you check the whole
language: that is expected.

If you open the app to look at your topic, use `npx vite --port 5180` (5173 and 5174 are used by others), then
`http://localhost:5180/lexo/?mock=1`, run `localStorage.setItem('lexo.lang','es')` in the console and reload, and
stop the server when done. The Spanish Grammar page lists only the written topics; pages have the language in the
address (`#/es/grammar`, `#/es/grammar/<slug>`).

## 8. After the topics of a level

As for German (stage 6 finish, [docs/CONTENT-de.md](CONTENT-de.md) §8): `placement.json` (a list per level, `"A1"`,
`"A2"` and `"B1"`: question ids from 15–20 core topics of that level, gap questions with one right answer, never `strict`), `pairs.json` (topics Ukrainian speakers confuse:
*ser* + *estar*, *estar* + *hay*, *tener-que* + *poder-querer*, *a-de* + *prepositions-place*…; both need a bank) and
reading texts in `src/content/es/reading/` (A1: 90–160 words, A2: 140–230 words, B1: 220–320 words; glossary nouns with their article: `- el billete — квиток`,
a verb or a form not in the dictionary form in brackets: `- vivir [vive]`, questions in Spanish). They are checked by
`node scripts/check-content.ts es` for the whole language.

For B1:

- **Placement `"B1"`**: 30–36 ids of B1 topics only (short topics have no level and stay out), 1–2 per topic. Take the ones
  that separate the level: `pluscuamperfecto`, `past-tenses-narration`, `subjuntivo-forms`, the subjuntivo triggers,
  `subjuntivo-time`, `relative-prepositions`, `imperfecto-subjuntivo`, `si-unreal`, `reported-speech-past`, `se-accidental`,
  `change-verbs`, `verbs-prepositions`. Leave out questions whose second mood or tense some speakers accept: the test has no
  «Мій варіант теж правильний».
- **Pairs** worth adding: `past-tenses-narration` + `pluscuamperfecto`, `subjuntivo-opinion` + `subjuntivo-emotions`,
  `subjuntivo-impersonal` + `subjuntivo-opinion`, `si-clauses` + `si-unreal`, `reported-speech-past` + `reported-commands`,
  `relative-prepositions` + `relative-subjuntivo`, `passive` + `ser-estar-participle`, `impersonal-se` + `se-accidental`,
  `subjuntivo-time` + `infinitive-clauses`, `futuro-perfecto` + `condicional-uses`.
- **Reading texts**, about 9, 220–320 words: stories in several past tenses, an opinion, a letter or an e-mail, a short news
  item, a dialogue with advice. Vocabulary A1–B1, a word beyond it in the glossary (12–18 entries); 4–5 questions in Spanish, at
  least one about a reason or an opinion that the text implies; 3–4 grammar notes, at least two to B1 topics. A
  subjuntivo or an irregular past form of a glossary verb goes in brackets (`- conseguir [consiga]`).

## B2 (batches 16–20)

Everything above holds; a B2 topic has `levels: [B2]` and the same layout. What differs:

- **Read first:** the B1 articles your `scope` names (with their banks) and one finished B1 topic of the same kind. A B2 topic
  that continues a B1 one recalls it in a line or two with a cross-reference and teaches only what is new.
- **Length:** 800–1600 words for a B2 topic, 300–700 for a short one; 22–26 questions as before.
- **Scope:** material of C1 is only mentioned. Register matters at B2: say where a form is written, formal, colloquial or
  regional, and give a form that is only informal or regional a note in the mistakes section (which keeps it out of the quiz).
- **Language:** words of A1–B2 (DELE B2 range): work, studies, society, media, environment, science and technology in everyday
  terms, opinions and arguments. No literary, legal or narrowly technical words. Sentences as a B2 learner reads them in a
  newspaper or hears in a discussion: up to about 20 words, three clauses at most. The grammar of all earlier levels and
  earlier B2 batches is used freely.
- **One right answer:** at B2 many gaps allow two forms (*-ra* / *-se* forms, indicativo or subjuntivo after *aunque* and *quizá*, *habría* / *hubiera* in the result clause, *el cual* / *el que* / *quien*). Give a gap only where the context leaves one, list every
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

- **Read first:** the B1 and B2 articles your `scope` names (with their banks) and one finished B2 topic of the same kind. Almost every
  C1 topic continues earlier ones: recall them in a line or two with a cross-reference and teach only what is new.
- **Length:** 900–1600 words for a C1 topic, 300–700 for a short one; 22–26 questions as before. A `scope` lists more than an
  article can teach in full: give the forms a learner should use most of the space, and those marked «лише впізнавати» a line or a
  table row.
- **Register is part of the rule.** Say for each form whether it is neutral, written, administrative, journalistic, literary or
  colloquial. A form to recognise only (*hubo terminado*, *fuere*, *la casa que construyera*, *así me maten*) gets questions about its
  meaning or its everyday equivalent, never a `fill` that asks to produce it.
- **Language:** words of A1–C1 (DELE C1 range): society, economy, culture, science, law and administration as an educated reader
  meets them in the press; idioms where the topic needs them. Technical, legal and literary words get a translation in brackets the
  first time. Sentences up to about 28 words, but the taught point must stay easy to see; mix long written sentences with short
  spoken ones. The grammar of all earlier levels and earlier C1 batches is used freely.
- **One right answer:** at C1 two correct forms are the usual case, not the exception. Besides the B2 list, both are right in
  *el mejor que he leído / haya leído*, *no sabía que estabas / estuvieras*, *no dudo que es / sea*, *informar (de) que*, *la mayoría aprobó /
  aprobaron*, *lo / le ayudo*, *se le / se lo considera*, *debe / debe de haber salido*, *murió / se murió*. List every accepted form in `answer`, give the
  context that leaves one, or do not ask. Two connectors of the same role are never options of one `choice` question, even when one
  is more formal: a question about register names the situation in `q`, and the other options must be wrong there by form or by
  meaning, not only by tone.
- **Mistake lines: only what is wrong by the norm (RAE).** Three kinds:
  - wrong for everybody (*Hubieron quejas*, *No significa que es bueno*, *muy buenísimo*): an ordinary line, which becomes a quiz question;
  - regional or colloquial but common (*detrás mío*, *se los dije*, *Habla lindo*): a line with a note
    (`(розмовне)`, `(регіональне: …)`, `(у Латинській Америці …)`), which keeps it out of the quiz, and never called a mistake where it is the norm;
  - only heavy, old-fashioned or advised against by style guides (*el mismo* as a pronoun, *temas a tratar*, the condicional of rumour,
    long nominalisations): no mistake line at all; put the advice in the body.

  A clear-cut line is still checked in any context, and other natural corrections go after ` / `. When a topic is mostly about style or
  regions, take the 7 lines from the grammar around it (agreement, mood, preposition). If you cannot check the norm, leave
  the line out.
- **Notes that keep a line out of the quiz** are recognised by the words in section 4: розмовн, формальн, застар, регіон,
  латиноамер, Латинськ, Лат. Ам. A note such as «книжне» or «стилістично» does not, so such a line would still become a question. At
  least 5 lines of a C1 topic (4 of a short one) must be generated.
- **Order questions:** long C1 sentences have many natural orders. Use 6–11 tiles and a frame that fixes the order, or list every natural one.
- **Texts in questions:** tense, narrator's voice, connectors and conversation markers need 2–4 sentences or a mini-dialogue
  in `q`. Invent people, companies and news; no real persons and no quotations from books or laws.
- **Explanations** stay in plain Ukrainian. Name the difference («факт», «оцінка», «будь-хто», «написано офіційно»), not only the term.
- **Placement `"C1"`:** 30–36 ids of C1 topics only, 1–2 per topic, from at least 15 topics; gap questions with one right answer,
  never `strict`, none about register or region.
- **Pairs:** 8–12 new pairs of topics that are confused, at least half of them C1 with C1 or C1 with its B2 predecessor, for example
  `relative-mood` + `mood-speaker-view`, `conjecture-concession` + `concessive-advanced`, `datives-advanced` + `clitics-norm`,
  `result-intensive` + `correlatives`, `press-language` + `condicional-compuesto`.
- **Reading:** nine texts, `level: C1`, **380–520 words**: a column, an essay, a report with figures, an administrative letter or notice, a short story
  with free indirect style, an interview, a review, a popular-science article, a text on the Spanish of America. 16–20 glossary
  entries, 5 questions (at least three about what the text implies: a reason, an attitude, irony, the author's thesis), 4 grammar notes, at least
  three of them to C1 topics; together the nine texts should cover most C1 topics.

## C2 (batches 26–28)

Everything above holds, the B2 and C1 sections included; a C2 topic has `levels: [C2]` and the same layout. Batch 26 is text and
meaning (cohesion, punctuation, irony), batch 27 words and varieties (collocations, proverbs, regions, errors of native speakers), batch 28
literary, legal and older Spanish. What differs from C1:

- **Read first:** the B2 and C1 articles your `scope` names (with their banks) and one finished C1 topic of the same kind. Recall them in a
  line or two with a cross-reference; a C2 article never re-teaches a table that exists.
- **Length:** 900–1600 words for a C2 topic, 300–700 for a short one; 22–26 questions as before.
- **Scope:** nuance and the edges of the standard language, mostly to **understand and to choose precisely**. Say in the
  intro what the reader should do with the topic: use it, use it sparingly, or only recognise it. Old, legal, dialect and strongly literary forms
  (*hablare*, *díjole*, *es llegado*, *ustedes vais*, *lo hice fue ayer*) are recognised only: ask what they mean, who speaks to whom, what
  one says today, where one hears it. No `fill` or `order` asks to produce them; a `fill` may ask for the modern equivalent.
- **Language:** any educated vocabulary (DELE C2 range), but the difficulty belongs to the taught point: a rare word next to it gets a
  translation in brackets. Sentences up to about 35 words where the topic is long written syntax, shorter elsewhere; mix essay, column, contract,
  tale and dialogue. All earlier grammar is used freely.
- **Original texts only.** Old prose, verse, clauses of a law and headlines are your own short imitations: no quotation from a book, a
  song or a real law, no real persons or companies. Proverbs and set phrases are common property and may be given as they are. An imitation of
  old Spanish uses only forms attested in the RAE dictionaries or corpora; do not invent archaisms.
- **Mistake lines: wrong in the whole standard language** (pan-Hispanic norm: DLE, DPD, NGLE, *Ortografía*), not only in Spain.
  - Ordinary lines come from the grammar around the topic: agreement, mood, preposition, the place of a pronoun, a broken fixed phrase
    (*Bonito la has hecho*, *No díjole nada*, *sean cual fueren*). An old form in a sentence where it was never possible is a good line
    (*Quiero que vinieres*).
  - A form that is the norm or common in some country is never an ordinary line: give it a note from the C1 list (`(розмовне)`,
    `(регіональне: …)`, `(застаріле)`, `(у Латинській Америці …)`), which keeps it out of the quiz, or leave it out.
  - An ambiguous sentence, a repeated word, a weak metaphor, an old-fashioned word order are not mistakes: discuss them in the body.
  - At least 7 lines (short topics 4), at least 5 of them (4 in a short one) ordinary ones that become questions. The examples in a `scope`
    are proposals: check each in context, and drop it if you cannot check the norm. Complete a fragment to a whole sentence.
- **Register notes** say who uses the form, where, and with what effect: neutral, written, literary, legal, journalistic, colloquial, vulgar
  (просторічне), archaic, regional with the region named. For irony, suffixes and particles add the risk: friendly among friends, offensive to a
  stranger. A regional form is described without a judgement and without «неправильно».
- **One right answer:** near-synonyms, a neutral and a marked word order, a literal and an ironic reading are all correct
  Spanish, so the context must decide. Put 2–4 sentences or a mini-dialogue in `q`, and make the other options wrong by form, by fact or by
  meaning, never only by taste, tone or rarity. Good question kinds: what follows from the sentence, what the pronoun refers to, what the speaker really
  thinks, which continuation is possible, which plain sentence means the same, which verb the noun takes. «Which is more
  elegant?» is not a question. List every accepted form in `answer`; use `order` only for a neutral sentence with a fixed frame.
- **Punctuation and accent marks:** typed answers ignore `. , ; : ! ? ¿ ¡` and forgive accents, and a mistake pair that differs only there gives no
  question. A comma is asked about in a `choice` (what this sentence means, which of the sentences says it), an accent in a `choice` or
  a `strict` gap that is not at the start of the sentence.
- **Explanations** stay in plain Ukrainian. A term (*гіпербатон*, *літота*, *анафора*) is explained in the same sentence the first
  time and is never what a question asks for.
- **Route and links:** the order of the topics is `route.json`, `"C2"`. Titles are long: copy the reference from the syllabus.
- **Placement `"C2"`:** 26–32 ids of C2 topics only, 1–2 per topic, from at least 14 topics; gap questions with one right answer, never
  `strict`, none about region, register, old forms or the meaning of a proverb. Most will come from `parallelism-essay`,
  `ambiguity-scope`, `rhetorical-questions`, `irony-litotes`, `untranslatable-particles`, `collocations-precise`, `suffixes-shifted`,
  `doublets-learned`, `native-speaker-errors`, `absolute-constructions`, `hyperbaton`, `ra-form-archaic`, `legal-contract-language`,
  `text-cohesion`; write a few suitable gap questions in each of these banks. The short topics have no level and stay out.
- **Pairs:** 6–9 new pairs, at least half of them C2 with C2 or C2 with its C1 predecessor, for example `text-cohesion` + `determiners-formal`,
  `parallelism-essay` + `correlatives`, `irony-litotes` + `rhetorical-questions`, `untranslatable-particles` + `speech-markers`,
  `suffixes-shifted` + `augmentatives`, `ra-form-archaic` + `future-subjunctive`, `legal-contract-language` + `administrative-language`,
  `literary-enclitics` + `classical-spanish`, `absolute-constructions` + `participle-gerund-clauses`.
- **Reading:** nine texts, `level: C2`, **480–650 words**: an ironic column, an essay with a thesis, a short story in an elevated style, a
  stylised page of older Spanish with a modern frame, a contract or a notice with comments, a dialogue or monologue in regional colloquial Spanish, a review,
  a text on language and the norm, a popular-science article on words. 16–20 glossary entries, 5 questions (at least four about what the
  text implies: irony, the author's thesis, whose voice it is, what a clause obliges to), 4 grammar notes, at least three of them to C2
  topics; together the nine texts should cover most C2 topics.
