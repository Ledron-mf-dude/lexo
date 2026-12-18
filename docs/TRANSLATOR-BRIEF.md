# Brief for translators of the explanations

You translate the explanations of a Lexo grammar course into the reader's language. Lexo is a language-learning PWA:
a course teaches a **study language** (`<study>`: `en`, `de` or `es`), and its explanations exist in Ukrainian (the
**base**). You write a **translation layer** that gives a reader of `<native>` (`en`, `de` or `es`) the same course
explained in their own language.

Parameters of your task:

- `<study>`: the course (`src/content/<study>/`).
- `<native>`: the reader's language you write in.
- the topics: a list of slugs, or a batch of `src/content/<study>/syllabus.json` (German and Spanish), or a batch of
  `src/content/en/i18n/batches.json` (English: it has no syllabus; its 297 articles carry `levels` in their front
  matter). Reading texts are named by slug too.

Nothing in the app needs changing for a layer: the build finds the files.

**The English course’s work plan** is `src/content/en/i18n/batches.json`, the same for every reader’s language:
`{ "batches": [ { "id": "A1-1", "topics": [slugs…], "texts": [slugs…] }, … ] }`. Each article and each text is in
exactly one batch: articles grouped by their first level in the order of `route.json` (5–7 per batch, at most about 250
questions), the short topics in `S-1` … `S-7` (10–11 each), the texts of a level spread over that level’s batches. A translator
takes one batch id, translates its topics and texts, and checks them with
`node scripts/check-content.ts en --native <native> --batch <id>`; batches can be done in any order and in parallel,
because titles (`docs/TERMS-<native>.md`) and category names (`names.json`) are fixed beforehand. Do not edit
`batches.json`; report a batch that is too large.

## 1. Read first

- `CLAUDE.md`, sections «Grammar content», «Exercises», «Reading» (formats and rules of the base).
- `src/lib/content/layer.ts`, the comment at the top (the layer formats) and `SECTION_TITLES`.
- `docs/TERMS-<native>.md`: the grammar terms of your language. **Reuse them; add each new term you introduce.** Create
  the file from the table in §6 if it does not exist.
- For German and Spanish courses: `docs/CONTENT-<study>.md` (how the base was written) and `docs/REVIEW-<study>.md`.
- The pilot, as the model of tone, depth and format: `src/content/de/i18n/en/` (`sein-haben`, `perfekt`,
  `ja-nein-doch`, the text `hallo-ich-bin-olena`) and `src/content/es/i18n/en/` (`ser-estar`, `gustar`,
  `present-regular`, one text). For the English course, and for every monolingual layer: `src/content/en/i18n/en/`
  (`parts-of-speech`, `to-be`, the text `a-family-photo`).
- For the English course in another reader's language (`de`, `es`): the titles, reading topics and terms are in the
  section «English course» of `docs/TERMS-<native>.md`, and `names.json` exists already. The English layer
  (`src/content/en/i18n/en/`) explains every article without Ukrainian and may help you read the base, but the base
  stays the source: your traps section is the translation traps of your reader, not «Easily confused».
- For each of your topics: the base article `src/content/<study>/grammar/<slug>.md` and bank
  `src/content/<study>/exercises/<slug>.json`, in full. For each text: `src/content/<study>/reading/<slug>.md`.

## 2. Files you create

All in `src/content/<study>/i18n/<native>/`. Create only these; edit nothing else (other translators work in
parallel). If you find a mistake in the base (a wrong example, a missing answer, a confusing rule), do not fix it:
report it.

### `grammar/<slug>.md`: the whole article

```markdown
---
title: Sein and haben: to be and to have
category: Verbs
aliases: [Sein, Haben, The verb sein]
tags: [sein, haben, bin, ist, to be, to have, age]
---
Intro paragraph…

## Topic sections, as many as the base has, in the same order
## <choose>
## <traps>
## <mistakes>
```

- Front matter: `title`, `category`, `aliases`, `tags` in your language. **No** `levels` or `wordTags`: they come from
  the base. A list value is split on commas, so an alias must not contain a comma.
  - `title`: a natural title in your language, keeping the study-language words of the base title (*Sein and haben*).
    Titles of the same course must be unique.
  - `category`: the name of the base category in `names.json` (below); every article of a base category gets the
    same name.
  - `aliases`: names a reader might search for or refer to the topic by. Keep the study-language ones of the base
    (*Sein*, *Haben*), translate the rest.
  - `tags`: search words. Keep the study-language forms, translate the Ukrainian ones.
- **Role sections.** Three sections have fixed headings per language (`SECTION_TITLES` in lib/content/layer.ts), because
  the app finds them by heading: the summary block at the top of the page, the weights of «Rule» in the quiz, the
  mistake cards.

  | role | uk (base) | en | de | es |
  |---|---|---|---|---|
  | choose | Як вибрати | How to choose | Wie wähle ich? | Cómo elegir |
  | traps | Пастки перекладу | Translation traps | Übersetzungsfallen | Trampas de traducción |
  | traps, when `<native>` = `<study>` | — | Easily confused | Leicht verwechselt | Fácil de confundir |
  | mistakes | Типові помилки | Common mistakes | Typische Fehler | Errores frecuentes |

  Write them exactly so, as `## ` headings, in the base's order; the mistakes section is the last one. Other
  headings are yours to translate freely.
- **The mistakes section** keeps every line of the base with the **same study-language sentences**, character for
  character, including the `**bold**` marks inside them: the id of each «find the mistake» question is computed
  from the wrong sentence, and the answers come from the base. Translate only the notes around them:

  ```markdown
  - ✗ *Ich habe gestern Fußball gespielen.* (no such form) → ✓ *Ich habe gestern Fußball **gespielt**.*
  ```

  Keep the alternatives after ` / `. Do not add, drop or reorder pairs. A note with a register or regional mark
  (BrE, AmE, colloquial…) is fine; whether a pair is used in the quiz is decided by the base.
- **References** to other articles: write them as Markdown links with the target's title in your language, in your
  language's quotes: `[“Negation: nicht and kein”](/grammar/negation)`. Every article the base refers to must be
  referred to here too (the checker compares them). Do not link inside the mistakes lines. When the target is not
  translated yet, look for its title in the layer first (`grep -rh "/grammar/<slug>)" src/content/<study>/i18n/<native>/`)
  or in «Titles already used in links» of `docs/TERMS-<native>.md`, and reuse the one already given; if there is
  none, give it a title in the style of the base's and report it. When
  you translate an article that others already link to, use the title they used or report the links to update.
- Keep the Markdown conventions of the base: tables, `**bold**` forms, *italic* examples, no bold directly between a
  letter and an apostrophe (`**I'll**`, not `I**'ll**`).

### `exercises/<slug>.json`: an overlay by question id

```json
{
  "sein-haben-1": { "why": "A job is said with *sein*, …" },
  "sein-haben-19": { "why": "…", "hint": "(sein or haben?)" },
  "present-regular-12": { "why": "…", "q": "Nosotros ___ (to live) en Madrid." },
  "x-7": { "why": "…", "options": ["…", "…", "…"] }
}
```

- One entry per question of the base bank (all of them, every type: `choice`, `fill`, `order`). The «find the mistake»
  questions are not in the bank: they come from the article's mistakes section.
- `why`: always. `hint`: when the base has a hint with Ukrainian in it (a cue «(вона)», a translation of the sentence
  to build). `q`: only when the base question has Ukrainian in it (a cue in brackets); keep the study-language
  sentence and its `___` exactly. `options`: only when some options are Ukrainian; same count and order, the
  study-language options unchanged.
- Never copy `answer`, `options` without Ukrainian, `words` or `type`: questions, answers and ids are the base's.
  Progress and the answer log do not depend on the explanation language.

### `reading/<slug>.md`: an overlay of a text

```markdown
---
topic: Introductions
summary: One line for the list of texts.
---
## Words
- der Kollege — colleague
- gern — gladly (singe gern — I like singing)

## Grammar
- sein-haben — Ich *bin* 24 Jahre alt und komme aus der Ukraine, aus Lwiw. — Age is said with *sein*, …

## Questions
? Woher kommt Olena?
= The text says: *Ich komme aus der Ukraine, aus Lwiw.* …
```

- The headings `## Words`, `## Grammar`, `## Questions` are file markup in English for every language.
- `## Words`: one line per glossary line of the base, the left side as in the base (article included; the `[forms]`
  may be left out), the translation in your language.
- `## Grammar`: the base line with its slug and example sentence unchanged, the note in your language.
- `## Questions`: `? question` copied from the base, then `= explanation` in your language. The options are not
  repeated; they stay in the study language. The options are shuffled on screen: never name an option by its place.
- The text itself and its title are never copied.

### `names.json`: names of categories

`{ "categories": { "<base category>": "<name in your language>" } }` with every category of the course, so the topic
list is in one language even before all articles are translated. Create it with your first batch; later batches add
to it only if the base gains a category. For the English course it is written before the batches start, together
with the titles and reading topics of the «English course» section of `docs/TERMS-<native>.md`: use them, do not
edit them, and report a name that does not fit.

## 3. How to write

- **Write a textbook for this reader, not a translation.** The base explains German or Spanish to a Ukrainian. Your
  reader knows `<native>` and its grammar terms, so explain from there: natural, idiomatic `<native>` of a good
  grammar book, short sentences, the terms of `docs/TERMS-<native>.md`. Do not calque Ukrainian word order or
  phrasing; do not keep a remark that only makes sense to a Ukrainian.
- **Comparisons with the reader's language are rewritten, not translated.** Everything the base says about Ukrainian
  («в українській…», «українською кажемо…», a table «Українською | Німецькою») becomes the corresponding comparison
  with `<native>`, or goes away when there is nothing to compare. Add a comparison where `<native>` itself leads into a
  mistake (English *I am hungry* → German *Ich habe Hunger*; English *do* in questions; English *I like* → Spanish
  *me gusta*).
- **The traps section is written anew for this reader.** List the places where `<native>` leads to a wrong
  study-language form: false friends, structures that look parallel and are not, words where `<native>` makes a
  distinction the study language does not (or the other way round). Keep the base's points that also hold for your
  reader; drop those that are about Ukrainian only. Aim for 4–7 points with an example each.
- **When `<native>` is the study language** (an English reader of the English course, a German reader of German): the
  reader needs no translation, so the article is a monolingual one, as in a grammar for native speakers or advanced
  learners. The traps section is then **«Easily confused» / «Leicht verwechselt» / «Fácil de confundir»**: forms of the
  language itself that are easy to mix up (*its / it's*, *lie / lay*, *fewer / less*, *seit / seitdem*, *por /
  para*), an older or regional usage a reader may know, a usage that native speakers use but a test does not accept.
  Explanations of questions say why, in plain words, without translating the example. Hints that are a translation of
  the sentence to build become a paraphrase or a description («(a question about the weekend)»).
- **Study-language text is untouched.** Every example, every form in *italics* and **bold**, every sentence of the
  study language stays exactly as in the base. When an explanation translates an example, translate it into
  `<native>` («— I’m Anna.»). If you think an example is wrong, report it.
- **A new study-language example** (a trap written for this reader) is allowed only where the section needs it, must be
  unquestionably correct (or clearly marked wrong), and is listed in your report for review.
- **Typography of `<native>`**: English “quotes”, ’ apostrophes, — dashes, British spelling (*centre*, *colour*); German „Anführungszeichen“, Spanish
  «comillas». Keep `…` and the Markdown of the base.
- **No Cyrillic** may remain in a layer of another language (the checker fails on it). A Ukrainian word quoted in the
  base for comparison becomes the `<native>` equivalent.
- `why` follows the base: the rule, why this answer fits this sentence, for `choice` why the tempting wrong option
  fails; accepted alternatives are mentioned. Keep its length roughly; do not add rules that the article does not
  teach.
- **Terminology**: one term per concept across the whole course (and across courses in the same `<native>`). Take it
  from `docs/TERMS-<native>.md`; when you need a new one, choose the term of a mainstream textbook for this reader and
  add it to the file (term, what it means, the base's Ukrainian term).

## 4. Verify

```bash
node scripts/check-content.ts <study> --native <native> --only <slug,slug,…>   # or --batch N (English: --batch A1-1) / --level A1
npm run build
```

- The check must show your topics and texts with no `✗` errors. It compares each file with the base: the role
  headings, the same mistake sentences (the same question ids) and corrections, every article the base refers to,
  every question id with `why`, `hint` / `q` / `options` where the base has Ukrainian, every glossary word, grammar note
  and question of a text, no Cyrillic, CRLF line endings. Topics you did not translate are listed as «not translated
  yet» and do not fail (`--strict` makes them fail).
- Warnings (`!`): read each one. A different number of sections or a much shorter text is fine when it is on purpose.
- Every file uses CRLF line endings, like the rest of the content.
- Re-read every file once as a reader of `<native>` would: is it natural, is every term the one of TERMS, is every
  study-language example unchanged?
- Optional, in dev: `npm run dev`, open `http://localhost:5173/lexo/?mock=1`, set Account → interface language to
  `<native>` and the study language to `<study>`; the article, its quiz feedback, «Rule» and the reading text are in
  `<native>`, with no note above them.

## 5. Commit and report

- Commit on your branch with the message `<Study language> explanations in <native>: <what>` (for example
  `German explanations in English: batch 2`), ending with the line
  `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. Do not push; do not touch `main`.
- Report briefly: branch and commit; the topics and texts done (and any left out, with the reason); terms you added to
  `docs/TERMS-<native>.md`; points of the base you think are wrong or unclear (with slug and line); anything in this
  brief or in the checker that did not fit.

## 6. Starting a TERMS file

`docs/TERMS-<native>.md`, one table per study language when they differ:

```markdown
# Grammar terms in <native>

| Term | Meaning | Base (uk) |
|---|---|---|
| accusative | the case of the direct object | Akkusativ / знахідний |
| past participle | gespielt, gegangen | Partizip II / дієприкметник |
```
