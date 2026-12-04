# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

Lexo is an English vocabulary trainer with spaced repetition, a grammar knowledge base, and grammar exercises. It is a PWA built with Vite 8, React 19, TypeScript, and Tailwind v4. User data lives on the device (IndexedDB) and the app needs no sign-in; an optional Google sign-in (Firebase Auth + Firestore) adds a cloud copy and sync between devices. The site is deployed to GitHub Pages at `/lexo/`. There is no custom backend.

The UI text is in Ukrainian. Grammar explanations are in Ukrainian, and all examples are in English.

## Commands

```bash
npm run dev      # http://localhost:5173/lexo/
npm run build    # tsc -b && vite build (type errors fail the build)
npm run lint     # oxlint
```

- **Tests:** there is no test runner. Verify changes with `npm run build`, `npm run lint`, and the mock mode below.
- **Mock mode:** open `http://localhost:5173/lexo/?mock=1` in dev.
  - The local store then uses its own IndexedDB database (`lexo-mock`), so a real local dictionary is never touched.
  - [src/dev/mock.ts](src/dev/mock.ts) fills it once with generated words, tags, progress and review logs; changes persist across reloads, and `__lexoMockReset()` refills it.
  - It is dev-only and does nothing in production builds.
  - Use it to exercise UI flows without writing answers into a real account's progress.
  - **Fake cloud:** `?mock=1&cloud=<name>` replaces Firebase with [src/lib/store/fakeCloud.ts](src/lib/store/fakeCloud.ts): «Увійти» signs in at once as `<name>` (`cloud=1` is «tester»), and the «cloud» is the IndexedDB database `lexo-fake-cloud`, shared by all tabs. Add `&device=b` for a second device: another local database (`lexo-mock-b`), not seeded. Two tabs then sync with each other; `__lexoOnline(false)` makes the fake cloud unreachable; `__lexoSync` exposes `state()`, `syncNow`, `signIn`, `signOut` and the persisted sync state. A different `<name>` on a device that holds another account's data shows the «замінити / об'єднати / скасувати» choice.
  - **Fake old Supabase project:** in mock mode the import screen (`#/account/import`) talks to [src/dev/legacyMock.ts](src/dev/legacyMock.ts), which answers `fetch` with generated rows (more than 1000 in most tables, served 1000 at a time, the same on every run). Any email and password work, except password `wrong`, an email starting with `paused` (HTTP 540) or `down` (unreachable). `__lexoLegacySession()` leaves an old-app session in localStorage, to try the import without a password.
  - The mock no longer needs `VITE_SUPABASE_URL` or a `.env.local`.
- **Deploy:** a push to `main` builds and deploys through [.github/workflows/deploy.yml](.github/workflows/deploy.yml). `VITE_BASE` is set from the repo name there.
- **`.env.production`** holds public values only: the Firebase ones (below) once the owner has created the project, and the old Supabase URL and publishable key (RLS protects that data), which only the one-time «Перенести дані зі старого акаунта» screen uses. [.github/workflows/keep-alive.yml](.github/workflows/keep-alive.yml) pings Supabase so the free project does not pause while the import screen is still needed.
- **Firebase config:** `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_APP_ID` and `VITE_GOOGLE_CLIENT_ID` (see `.env.example`), read in [src/lib/cloudConfig.ts](src/lib/cloudConfig.ts). They are public and belong in `.env.production`; Firestore rules ([firestore.rules](firestore.rules), pasted into the Firebase console by hand) protect the data. Without them the build is guest-only and Account says sign-in is not set up.
- **PWA caching:** the app uses `vite-plugin-pwa` with `autoUpdate`, so a new deploy appears on the second page load.

## Architecture

**Static content vs. user data.**
- Grammar articles and exercises are files in the repo. The content plugin [vite/lexoContent.ts](vite/lexoContent.ts) prepares them at build time as virtual modules (see «Grammar content»), and the service worker precaches every chunk, so they work offline.
- User data lives on the device: [src/lib/store/local.ts](src/lib/store/local.ts). The plan for this, for Google sign-in with Firestore sync, and for other languages is [docs/PLAN-guest-and-languages.md](docs/PLAN-guest-and-languages.md) (stages 1–3 are done: the local store, sync and sign-in, the import from Supabase and the guest's data protection).
  - Collections: `words` (with `lang`, default `'en'`, and `tagIds`, which replaces `word_tags`), `tags`, `progress` (id = the word's id), `reviews` (word practice log) and `answers` (grammar log).
  - Every record has `id`, `u` (last change, ms) and, once deleted, `d`: deleted records stay as tombstones for a later sync, and `all` / `get` never return them. `merge` takes records from elsewhere, the newer `u` winning per record; they count as `remote` (not sent back to the cloud) unless `{ local: true }` is passed, as the backup restore and the Supabase import do, so a signed-in device uploads them.
  - Records sit in memory and are saved to IndexedDB (`idb-keyval`, database `lexo`, store `packs`) in packs: `words`, `tags`, `progress`, and one pack per month for the logs (`reviews-2026-12`, `answers-2026-12`). Changed packs are written after a 400 ms pause and at once on `visibilitychange` / `pagehide`. `meta` holds `SCHEMA_VERSION`. Without IndexedDB (private mode) the store works in memory (`isPersistent()` is false; Account says so).
  - `subscribe` reports each change (collection, record ids, packs, and `remote` for records merged from the cloud). A tombstone keeps `at` and `lang`, which decide its pack. In dev, `?device=<x>` opens another database (`lexo-<x>` / `lexo-mock-<x>`); `DB_NAME` is exported.
  - [src/lib/store/model.ts](src/lib/store/model.ts) holds the word operations and maps records to the row shapes the UI has always used (`due_at`, `created_at`, `audio_url`…). `addWords` creates each word's `progress` record (formerly a DB trigger); `deleteWords` tombstones the word and its progress, and review rows of a deleted word are filtered out on read. A deleted tag is filtered out of `tagIds` on read.
  - A new field is a new record field (with a default when read) plus a `SCHEMA_VERSION` bump; there are no SQL migrations. `supabase/migrations/` is an archive of the old schema.

**Grammar content** ([src/lib/grammar.ts](src/lib/grammar.ts)):
- Articles live in `src/content/grammar/<slug>.md`. The front matter has `title`, `category`, `levels` (CEFR, from `LEVELS`: A1–C2), `aliases`, `tags`, and an optional `wordTags`.
- Short «X чи Y» topics (say/tell, lie/lay, until/by…) have the category «Короткі теми» (`SHORTS` in grammar.ts) and `levels: []`. They belong to no level: in «За рівнями» they form their own group after C2, they stay out of the route and the placement test, and the «Короткі теми» chip on the Grammar page toggles their category filter. An article without levels is no longer given a default one, so every other article must list its levels.
- The front matter parser is hand-rolled, with one `key: value` per line. List values are split on commas, so an alias must not contain a comma.
- Cross-references are written as `«Article title»` in the body and resolved to links through titles, title variants and aliases. An unresolved reference stays plain text.
- Loading ([vite/lexoContent.ts](vite/lexoContent.ts)): parsing lives in pure modules ([src/lib/content/articles.ts](src/lib/content/articles.ts), [src/lib/content/questions.ts](src/lib/content/questions.ts)) that the plugin runs in Node. They must not use browser or Vite APIs and import each other with `.ts` extensions.
  - `virtual:lexo/grammar` holds the article metadata (`articles`, always in the bundle) and loaders. An article's body and terms come from `loadArticle(slug)`; pages read it with `use(loadArticle(slug))` inside Suspense (the route's, or their own as `RuleSheet` does). Full-text search loads on the first query (`loadTextSearch`); title and topic matches need no load.
  - `virtual:lexo/exercises` holds the question ids per topic (`exerciseIds`; progress, statuses and Stats need only these) and a loader per bank. A page that draws questions calls `use(loadQuestions(slugs))` for every topic it draws from; `itemsOf` / `bankOf` read the loaded banks only.
  - Editing a file in `src/content/grammar` or `src/content/exercises` rebuilds the content and reloads the page in dev. Types of the virtual modules are in [src/virtual-lexo.d.ts](src/virtual-lexo.d.ts).
- The search index is MiniSearch, ranked by title and topic first.
- The article page shows `## Як вибрати` at the top as a «Коротко: як вибрати» block (open or closed per device, `articleSummaryPref`) and leaves it out of the body below.
- The article list folds its groups (category or level); the opened ones are remembered in `localStorage` (`lexo.grammarOpen`). A level or topic filter unfolds everything. In «За рівнями» the study level of the route comes first and is open by default.
- Before it, every article has `## Як вибрати` (numbered steps for choosing the form) and `## Пастки перекладу` (where Ukrainian leads to a wrong English form). `ruleFinder` gives these two summary sections and `## Типові помилки` a lower weight, so «Правило» opens the section that explains the rule.
- Each article ends with a `## Типові помилки` section of lines in the form `- ✗ *wrong* → ✓ *right*`. [src/pages/GrammarArticle.tsx](src/pages/GrammarArticle.tsx) styles lines that start with ✗ as mistake cards.
- **Markdown pitfall:** bold markers directly between a letter and an apostrophe do not render (`I**'ll**`). Bold the whole word instead (`**I'll**`).

**Exercises** ([src/lib/exercises.ts](src/lib/exercises.ts)):
- Each bank is `src/content/exercises/<slug>.json`, and the file name must match the article slug.
- A file has the shape `{ "questions": [...] }`. There are three question types, all with `id`, `why` and an optional `hint`:
  - `choice`: `q`, `options`, and `answer`, which is an index into `options`;
  - `fill`: `q` containing `___`, and `answer`, which is a list of accepted strings;
  - `order`: `words`, and `answer`, which is a list of accepted sentences.
- A fourth type, `fix` («Знайди помилку»), is not written in JSON. `mistakeQuestions` generates it from the article's `- ✗ *wrong* → ✓ *right*` lines; alternatives after ` / ` become extra accepted answers. Pairs with «…», a slash inside a span, a BrE/AmE/register note, or a punctuation-only change are skipped. The id is a hash of the wrong sentence, so editing that sentence resets its log history. In the quiz, about 30% of draws show the corrected sentence instead, and the learner can mark an unrecognised correction as right («Мій варіант теж правильний»), which logs a newer correct row.
- **Explanations (`why`)** state the rule, why the answer fits this sentence and, for choice questions, why the tempting wrong option fails; accepted alternatives are mentioned. English goes in `*italics*`, which the quiz renders (`RichText`). In find-the-mistake feedback the changed words are highlighted (`lib/wordDiff.ts`).
- **One right answer, or all of them.**
  - A `choice` question must have exactly one option that is right in context. The distractors must be wrong, not just less typical: a train that «will leave» at 9:15 is not a mistake.
  - A `fill` gap where several words fit (would / could / might, just / already, a time-clause tense) either lists them all in `answer` or narrows the gap with a cue: a base verb in brackets in `q`, or a `hint` such as «(досі)» or «(do / make)».
  - A `- ✗ … → ✓ …` pair must be wrong in any context, so add the words that rule out the right reading (*I drink the coffee every morning*, not *I like the coffee*). Other natural corrections go after ` / `. A form that is only informal or regional gets a BrE/AmE/розмовне note, which keeps it out of the quiz.
  - An `order` sentence lists every natural word order, for example a clause or a time phrase moved to the front, or a separable phrasal verb.
  - After an answer the quiz shows the other accepted answers («Також правильно»). A typed or built answer that was not recognised can be counted with «Мій варіант теж правильний»; the placement test does not offer this.
- Invalid questions are skipped with a build warning from the content plugin, not rejected.
- Text answers are compared ignoring case, extra spaces, curly apostrophes, punctuation and contractions (`canon` spells out `n't`, `'re`, `'m`, `'ll`, `'ve`, `'d` as «would», and `'s` after pronouns).
- `drawDeck` picks questions through `prioritize`: never-answered first, then latest-wrong, then the rest by oldest answer (from `answerHistory` of `exercise_log`), so a topic is covered in full before anything repeats. It then interleaves the question types. Unseen questions are marked «нове» in the quiz.
- `useLogAnswer` writes each answer to the local store (`answers`); the store change refreshes the log query.
- Answers go to the `answers` collection, read as `exercise_log` rows (`useExerciseLog`). The "mistakes" review ([src/lib/exerciseLog.ts](src/lib/exerciseLog.ts) `allMistakes`) picks the questions whose latest answer was wrong.
- Question ids must stay stable, because the log references them.
- Placement test and learning path ([src/lib/learningPath.ts](src/lib/learningPath.ts)):
  - [src/pages/Placement.tsx](src/pages/Placement.tsx) is at `/grammar/placement`, declared before `grammar/:slug`.
  - It asks blocks of 6 questions per level, A1 → A2 → B1 → B1+ → B2 → C1 → C2, one per topic. A level counts as passed with 5 right. A failed block does not end the test; only a block with no right answers does.
  - The questions come from a hand-picked list per level, [src/content/placement.json](src/content/placement.json), of question ids. Whole banks are not used because they also hold harder and theory questions, and the test has no «Мій варіант теж правильний». A listed question must have a gap, be of that level, and have exactly one right answer.
  - Answers go to the grammar log (`answers`). The result (passed level, scores, weak topics) is kept in `localStorage` under `lexo.placement`.
  - [src/components/LearningPath.tsx](src/components/LearningPath.tsx) on the Grammar page builds the route with `buildRoute`: weak topics first, then topics of the study level.
  - The course order is [src/content/route.json](src/content/route.json): the topics of each level in the order they are best learned (`courseStep` in grammar.ts). It orders the route within the same rank and the «За рівнями» list when there is no search query. Add every new article with levels to it; a missing topic goes last.
  - Before the test, the route panel offers a level picked by hand (the test itself is the «Сьогодні» card's button). It is saved as a placement with no scores and `passed` set to the level below.
  - A topic counts as learned (`topicStatus`, «засвоєно») when the latest answer is right for at least 80% of all its questions. The same rule is used by the topic list, the article, Stats and the route. Question-level wording is «правильно». The study level moves up once 80% of its topics are learned.
  - `QuestionView` and `Feedback` are exported from ExerciseQuiz for reuse.
- Quiz screen ([src/pages/ExerciseQuiz.tsx](src/pages/ExerciseQuiz.tsx)):
  - On phones the answers sit at the bottom (flex + `mt-auto`) and `Feedback` is a fixed bottom sheet with «Далі».
  - «Правило» opens [src/components/RuleSheet.tsx](src/components/RuleSheet.tsx): the article section picked by `ruleSectionIndex` ([src/lib/ruleFinder.ts](src/lib/ruleFinder.ts), clue words from `why` and the answer), with chips for the other sections. Article markdown is rendered by [src/components/ArticleMarkdown.tsx](src/components/ArticleMarkdown.tsx).
  - Per-device settings live in [src/lib/prefs.ts](src/lib/prefs.ts) (`createPref`): round length of a topic quiz (10 / 20 / whole topic) and auto-advance after a right answer. They are edited in `QuizSettings` under the result and on the Account page.
  - After a topic round the result shows whether the topic is now learned and the next route topic.
- Grammar page top ([src/components/GrammarHub.tsx](src/components/GrammarHub.tsx)): one «Сьогодні» card with the next step (due review → placement test → next route topic → mixed practice), then a chip row of tools. Route and contrast pairs open as panels (`grammarPanelPref`).
- Grammar review ([src/lib/grammarReview.ts](src/lib/grammarReview.ts), [src/components/GrammarReview.tsx](src/components/GrammarReview.tsx)):
  - `reviewSchedule` derives spaced repetition from `exercise_log`, with no extra table. A question answered wrongly returns after 1 → 3 → 7 → 14 days. A right answer counts as a step only after at least 80% of the interval.
  - `CONTRAST_PAIRS` lists topics that are easy to confuse. `personalPairs` orders them by the user's current mistakes.
  - The sessions are `/grammar/practice?review=1` (due questions, most overdue first) and `?pair=a,b` (topics alternate, topic name hidden). Both use `Quiz`'s `ordered` deck.
- Drills on the user's own sentences ([src/lib/sentenceDrills.ts](src/lib/sentenceDrills.ts), `/grammar/practice?type=words`, chip «На моїх словах»):
  - Generated in the browser from `words.example`. «Поставте дієслово у форму» blanks the verb group (auxiliaries + the verb, plus the particles of a phrasal word) and names the verb and the tense in the hint, so there is one right answer; the explanation is built from the tense rule, the spelling of this verb (irregular forms from [src/lib/irregularVerbs.ts](src/lib/irregularVerbs.ts)) and the time words of the sentence. «Складіть речення» uses short sentences without commas.
  - Safety rules: the user's word counts as a verb only by its `pos`, «to …», a phrasal particle or the irregular table; otherwise only with an auxiliary. A bare form needs a subject right before it (imperatives are skipped), questions are skipped, and put / cut / read without an auxiliary are skipped (present and past look alike).
  - Items carry the slug of the article that explains the form (so «Правило» works) and ids `mw-…`, which are in no bank: they do not change topic progress, the mistakes review or the spaced review.
- Writing coach ([src/pages/Writing.tsx](src/pages/Writing.tsx), `/grammar/writing`):
  - The text is checked by the public LanguageTool API ([src/lib/languageTool.ts](src/lib/languageTool.ts)). It is free and needs no key, but is limited to about 20 checks a minute.
  - `RULE_TOPICS` maps LanguageTool rule ids to article slugs.
  - Learnable mistakes become one personal card per sentence (`sentenceCards`). The cards are kept in `localStorage` ([src/lib/writingCards.ts](src/lib/writingCards.ts)).
  - The cards are practised as `fix` questions under the pseudo-topic `my-writing` (`/grammar/practice?type=mine`).
  - The British or American spelling check follows `lib/accent.ts`.

**Reading** ([src/pages/Reading.tsx](src/pages/Reading.tsx), [src/pages/ReadingText.tsx](src/pages/ReadingText.tsx), [src/lib/reading.ts](src/lib/reading.ts)):
- Graded texts are `src/content/reading/<slug>.md`, parsed by [src/lib/content/reading.ts](src/lib/content/reading.ts) into `virtual:lexo/reading` (metadata always loaded, a text through `loadText(slug)`). The file format is documented at the top of that parser.
  - `## Слова`: `- term [forms as they appear in the text] — переклад`. A phrase or an irregular form must be listed in brackets, or the word is not underlined in the text; the build warns about a term it cannot find.
  - `## Граматика`: `- article-slug — *sentence from the text* — пояснення`. The article page links back to the texts that use it (`textsForGrammar`).
  - `## Запитання`: `? question`, `- wrong`, `+ right`, `= explanation`. Exactly one `+`; the options are shuffled on screen, so the explanation must not refer to positions.
- Every word of the text is tappable: the glossary entry, the user's own word, or a MyMemory draft (only that word or sentence is sent). «Додати у словник» saves the sentence as the example.
- «Слухати текст» reads sentence by sentence (`speakParts`), highlighting the current one. Text size and speed are per-device prefs.
- Results (best score of the questions) are kept in `localStorage` (`lexo.reading`). The list suggests the first unread text at the grammar study level.
- Texts are original. Keep them natural English at the level, with Ukrainian explanations.

**Vocabulary practice** ([src/lib/session.ts](src/lib/session.ts), [src/components/practice/](src/components/practice/)):
- `pickWords` selects words by source: today, new, hard, all, or a subset.
- `buildQueue` builds one round per exercise type, in the order the user picked the types. A multi-exercise "complex" runs the rounds sequentially, not interleaved.
- `passage` (text with gaps plus a word bank, 5 examples per card, grouped by first tag) is also a group card and reuses `onMatched` grading. `dictation` reads a word's example aloud and compares the typed sentence word by word.
- `match`, `matchdef` and `cloze` use group cards: several words per card, with `commitFor` deciding when each word's result is recorded.
- Scheduling is SM-2 ([src/lib/sm2.ts](src/lib/sm2.ts)). Within a complex, a word's grades are combined with `complexGrade`, and `progress` is updated once per word per session. Every answer also goes to the `reviews` collection (read as `review_log` rows, last 90 days) for stats and streaks.
- [src/components/practice/Session.tsx](src/components/practice/Session.tsx) drives the flow.
- The Practice page shows the source tiles and «Почати» first; word count, level, tags and exercises are folded under «Налаштування» (`practiceSettingsPref`) with a one-line summary. The daily-goal chips appear only after tapping the goal.

**Tags and import:**
- The Tags page is reached from «Керувати тегами» on the Words page; the bottom bar has «Читання» in its place.
- [src/lib/tagTaxonomy.ts](src/lib/tagTaxonomy.ts) defines the built-in tags in two groups: «Теми» (meaning) and «Мова» (kind of expression). Any other tag name counts as the user's own («Мої теги»). The UI groups tags with `groupTags`.
- [src/content/wordTopics.json](src/content/wordTopics.json) maps a lowercased term to built-in tag codes. It loads lazily through `loadTopicDictionary`.
- `suggestTags` uses that dictionary for known words and simple shape rules (sentence, phrasal verb, -ing) for the rest. It is used in three places:
  - the «Підібрати теги» dialog on the Tags page ([src/components/AutoTagDialog.tsx](src/components/AutoTagDialog.tsx) plus `useAutoTag`);
  - the import dialog;
  - the word form.
- Tag names are matched by text. Renaming a built-in tag makes it a personal one, and article `wordTags` front matter refers to tags by name.
- [src/content/wordDetails.json](src/content/wordDetails.json) gives known words a plain-English definition and an example that contains the word. It loads lazily through `loadWordDetails` in [src/lib/wordDetails.ts](src/lib/wordDetails.ts). `fillFor` fills only empty fields and is used by the «Доповнити» card on the Words page, by import, and by the word form. Definitions must not contain the word itself, otherwise «Слово ↔ пояснення» becomes trivial.
- [src/content/wordLevels.json](src/content/wordLevels.json) holds the project's own CEFR estimate (A1–C2) for the built-in words. It is not Cambridge's English Vocabulary Profile, which is licensed. Personal sentences, names and narrow jargon have no level. The file loads lazily through `useWordLevels` ([src/lib/wordLevels.ts](src/lib/wordLevels.ts)). It drives the level badge and filter on the Words page, the level chips on Practice (not applied to a grammar-article subset), and «Словник за рівнями» on Stats.
- [src/lib/wiktionary.ts](src/lib/wiktionary.ts) looks words up on English Wiktionary. It is free, needs no key, and supports CORS; the text is CC BY-SA, so keep the attribution links. Wiktionary is used instead of dictionaryapi.dev, which is only a proxy over it and is often down, and instead of the Cambridge API, which is licensed.
  - It reads the transcription, the recording (Commons `{{audio}}`, British first) and the parts of speech from the page wikitext, plus a definition and an example from the REST definition endpoint.
  - Words it cannot find are remembered in `localStorage`, so the bulk lookup does not ask for them again.
  - The word form uses it with a debounce. Transcription, part of speech and recording are saved without asking; the definition and example need a tap.
  - [src/components/PronunciationCard.tsx](src/components/PronunciationCard.tsx) runs the bulk lookup on the Words page.
  - The data is stored in the word's `ipa`, `pos` and `audio_url`. Bulk import (`useImportWords`) saves these fields too, when the rows have them.
- «Слова з тексту» ([src/components/AddFromTextDialog.tsx](src/components/AddFromTextDialog.tsx)) works on pasted text.
  - [src/lib/textWords.ts](src/lib/textWords.ts) splits the text into tokens. It marks words already in the dictionary, matching inflected forms through `baseForms` and multi-word terms (including `sth`/`sb` placeholders) through `findPhrases`.
  - The user taps new words and can grow a selection into a phrase.
  - Each chosen word gets a draft translation from MyMemory ([src/lib/translate.ts](src/lib/translate.ts)) plus Wiktionary data. The sentence it came from becomes its example.
  - Only the chosen words are sent to these services, never the whole text.
- «Слова з картинки» ([src/components/AddFromImageDialog.tsx](src/components/AddFromImageDialog.tsx), button «З картинки» on the Words page) reads a photo or screenshot of a word list, for example one from a teacher.
  - OCR is Tesseract.js ([src/lib/ocr.ts](src/lib/ocr.ts)), imported dynamically on first use. The picture is read in the browser and is never sent anywhere. The worker script, the WASM core and the language models (`eng` ≈ 3 MB and `ukr` ≈ 2 MB, both are loaded) come from the jsDelivr CDN and are then cached by the browser, so the first run needs a connection.
  - `prepareImage` scales the picture (small screenshots up, phone photos down), makes it grey, stretches the contrast and inverts light-on-dark pictures (dark-theme screenshots). Page segmentation is «single block», so a table row stays on one line; «auto» is the second try when fewer than 2 words are found. Words of one line that are far apart (more than 1.3 × the median word height) become separate cells, which are the table columns.
  - [src/lib/wordList.ts](src/lib/wordList.ts) is pure (no browser APIs, so it can be run in Node) and turns the lines of cells into `{ term, translation, example, uncertain }`.
    - It strips numbering, bullets, part-of-speech marks and transcriptions. A misread transcription (`[o'tfizv/`) is recognised by its slash or bracket at the edge of the cell.
    - It splits a word from its translation by separators and by script (Latin or Cyrillic), in either order. With `translations: false` (the default in the dialog) it reads only the first English piece of each cell and ignores everything else, so a Russian or Ukrainian translation, even one misread as Latin gibberish, never becomes a word.
    - It repairs letters read in the wrong script. `englishLike` turns a Cyrillic look-alike inside the English word back into Latin («оп time» is «on time», «діє - умирать» is «die»), but only for short Cyrillic words, or for a Cyrillic-only piece that sits before a Cyrillic translation, so «кіт - cat» and «корова» are left alone. Also a lone «а» inside an English sentence, a lone Latin `y` inside Ukrainian text, a lone «3» before a Ukrainian word (it is «з») and `c0w`. A word that needed such a repair is marked «перевірте».
    - It writes `call (sb.) back` as `call sb back` and `take (one's) time` as `take one's time`, the placeholders `findPhrases` understands.
    - An English run after a word that is a sentence (5+ words, or 3+ with end punctuation) is that word's example. Low confidence (< `LOW_CONFIDENCE`), stray marks and an odd apostrophe mark the word «перевірте».
  - OCR always reads `eng+ukr`: with the English model alone the Cyrillic of a list becomes Latin gibberish. A translation printed in the picture is used only when «Взяти переклади з картинки» is ticked; by default the Cyrillic is ignored and MyMemory is asked for drafts, three requests at a time (`DRAFT_PARALLEL`), with `sb` / `sth` / `one's` replaced by «someone» / «something» / «your». Only words are sent. Words without a translation are not saved.
  - A word already in the dictionary (exact match after `clean`) is shown and skipped; a match by base form only gives the hint «схоже слово». Saving goes through `useImportWords`: the definition and example come from `fillFor`, the tags from `suggestTags`, plus an optional tag for the whole batch (for example «Урок 12»). Pronunciation is not looked up in bulk: the «Вимова» card on the Words page fills it afterwards.
  - There is no test runner. `wordList.ts` can be checked in Node (`node file.ts` strips the types), and the dialog in mock mode with a picture of a list.
- The development plan agreed with the owner is in [ROADMAP.md](ROADMAP.md).
- [src/lib/importFormats.ts](src/lib/importFormats.ts) parses the import formats. The format is chosen by file extension, then by content.
  - Formats: Anki `.txt` and `.apkg`, CSV/TSV/text lists (the separator is detected), Google Translate CSV, `.xlsx`, JSON.
  - If most rows are "Ukrainian, English", the columns are swapped.
  - `.apkg` needs `sql.js` (a WASM file, fetched only when needed), `fflate` and `fzstd` (for Anki 23.10+ `collection.anki21b`). All of them are dynamically imported, so they stay out of the main bundle.

**App shell:**
- Routing uses `HashRouter` because of GitHub Pages. Grammar pages and stats are lazy-loaded through `lazyPage` ([src/lib/lazyPage.ts](src/lib/lazyPage.ts)). After a deploy the service worker removes old chunks, so `lazyPage` reloads the page once when a chunk is missing. Use `lazyPage` instead of plain `React.lazy`.
- Scroll position is managed by the app, not the browser. `ScrollRestoration` in [src/components/Layout.tsx](src/components/Layout.tsx) opens each new page at the top and restores the position on Back. Do not use `autoFocus` on pages: it scrolls to the input. Call `focus({ preventScroll: true })` instead.
- The static route `grammar/practice` (mixed quiz) must be declared before `grammar/:slug`.
- User data goes through TanStack Query hooks in [src/lib/queries.ts](src/lib/queries.ts), [src/lib/exerciseLog.ts](src/lib/exerciseLog.ts) and [src/lib/reviewLog.ts](src/lib/reviewLog.ts). TanStack is only the React cache: `queryFn`s read the local store, mutations write to it, and [src/lib/queryClient.ts](src/lib/queryClient.ts) invalidates the queries of a collection whenever the store reports a change, so hooks do not invalidate by hand. Queries use `networkMode: 'always'` and never go stale by age. `useReviewWord` and `useLogAnswer` return a plain synchronous `mutate`.
- Offline: everything except the external services works without a connection, because writes are always local. [src/lib/offline.ts](src/lib/offline.ts) only tracks the connection; `OfflineBanner` in Layout says that Wiktionary, MyMemory and LanguageTool wait for the network. In dev, `__lexoOnline(false)` switches the app offline (`null` restores it), `__lexoQueryClient` exposes the client and `__lexoStore` the store.
- Sync ([src/lib/store/sync.ts](src/lib/store/sync.ts), plan §3.3–3.4). Signing in is optional; it adds a cloud backup and sync between devices.
  - Cloud packs ([src/lib/store/packs.ts](src/lib/store/packs.ts), pure, checkable in Node): `users/{uid}/packs/{name}` with names `^[a-z0-9-]{1,40}$`: `tags`; `words-<lang>-<0..15>` and `progress-<0..7>` by an FNV hash of the id; `reviews-<yyyy>-<mm>-<0..7>` and `answers-<lang>-<yyyy>-<mm>-<0..7>` by the UTC time of the answer (4-day parts of a month). A record never changes pack. A pack is one JSON string field (`{ rev, data, at }`), so Firestore indexes one field per document; `encodePack` refuses more than 1 000 000 bytes, dev warns above 700 KB. Logs are not compacted: time buckets keep each pack small (≈450 KB at 600 answers a day). `meta` holds `schema` and the `rev` of every pack.
  - Every local change (not `remote`) marks its cloud pack dirty, but only once the device has an owner. The dirty map (with counts, shown as «не відправлено»), the revisions last merged (`known`), the owner and the last sync time are kept in `localStorage` under `lexo.sync.<DB_NAME>`.
  - Push: a transaction (up to 8 packs each) reads `meta` and the dirty packs, merges record by record (`mergePack`: newer `u` wins, a tie goes to the tombstone, tombstones are kept forever), writes only the packs where the device had something newer with `rev + 1`, updates `meta`, and merges the cloud records the device lacked. Pushes run 30 s after the first unsent change, 1 s after a practice session or quiz round ends (`syncSoon()`), on tab hide, when the connection returns, on sign-in and on «Синхронізувати зараз».
  - Pull: only `meta` is watched (`onSnapshot`); packs whose `rev` differs from `known` and are not dirty are read (6 at a time) and merged. A cloud `schema` above `SCHEMA_VERSION` stops sync with «оновіть сторінку».
  - Owner: a guest's data goes to the first account that signs in (everything is marked dirty and every cloud pack is read: no data is lost on either side). Signing out keeps the data on the device, still owned by that account; «Вийти й стерти дані з пристрою» clears it. When a different account signs in on a device holding someone's data, sync waits and Account offers «Замінити» (erase the device and load this account), «Об'єднати» (give the device's data to this account too) or «Скасувати вхід».
  - The cloud is a `CloudAdapter` ([src/lib/store/cloud.ts](src/lib/store/cloud.ts)). [src/lib/store/firestore.ts](src/lib/store/firestore.ts) uses the modular `firebase` package (Auth with IndexedDB persistence and no popup resolver, Firestore with the default memory cache); it is imported dynamically only for someone who signs in or was signed in, its chunk (`firebase-*.js`) is left out of the PWA precache and cached at runtime instead (`vite.config.ts`).
- Google sign-in ([src/lib/googleSignIn.ts](src/lib/googleSignIn.ts)), as in MyWatchShelf: a full-page redirect to Google with `response_type=id_token`, a nonce and a one-time `state` (localStorage + cookie); the returned token goes to `signInWithCredential(GoogleAuthProvider.credential(idToken))`. The module is imported first in `main.tsx`: it takes `#id_token=…` out of the address and restores the route saved before the redirect (`lexo.returnTo`) before the HashRouter starts. The redirect URI is `location.origin + location.pathname`, so it must be registered exactly (`https://<user>.github.io/lexo/`, `http://localhost:5173/lexo/`).
- Auth: `AuthProvider` ([src/lib/auth.tsx](src/lib/auth.tsx)) provides the signed-in user from sync (`{ id, email, name, photo }`, or null for a guest) and `loading` while a sign-in is restored; `useAuth` and the context are in [src/lib/authContext.ts](src/lib/authContext.ts) (split for oxlint's `only-export-components`). Account ([src/components/CloudAccount.tsx](src/components/CloudAccount.tsx)) shows sign-in, the account, sync state with retry, sign-out and the other-account choice; `OfflineBanner` adds a line when sync fails or waits for that choice.
- Import from the old Supabase account (plan §3.7; Account → «Перенести дані зі старого акаунта», route `account/import`, [src/pages/LegacyImport.tsx](src/pages/LegacyImport.tsx), [src/lib/legacyImport.ts](src/lib/legacyImport.ts)):
  - `@supabase/supabase-js` is imported dynamically when the import starts, so it stays out of the main bundle. The session is kept in memory only (`persistSession: false`) and signed out at the end; the session the old app left in localStorage (`sb-<ref>-auth-token`) is offered as «Перенести дані цього акаунта» (no password) and removed after the import.
  - Every table (`words`, `tags`, `word_tags`, `progress`, `review_log`, `exercise_log`) is read in pages of 1000 rows (PostgREST's max-rows) in a stable order, with an exact count, until the count is reached or a page is empty.
  - [src/lib/store/legacy.ts](src/lib/store/legacy.ts) (pure, checkable in Node) maps the rows to records. Ids stay the Supabase ids, and `u` comes from the rows (word: `created_at`; progress: its latest review; logs: the answer time; tags: 1), so a second import, or one on another device, adds nothing and never overwrites a later local edit or deletion. A device word with the same term or tag with the same name (another id) is reused: the old rows point to it, the old schedule of such a word is dropped.
  - Errors: wrong password, no connection, and an unreachable or paused project (HTTP 540, 5xx, or a failed fetch) each get their own message. There is no «Забули пароль?»: the old recovery flow is gone.
  - The screen and the dependency go once nobody needs them (plan §7); `supabase/migrations` stays as an archive.
- Guest data protection (plan §3.6, [src/lib/dataGuard.ts](src/lib/dataGuard.ts)):
  - `navigator.storage.persist()` is asked once the device holds a word or an answer, not on first paint; Account → «Збереження даних» shows whether storage is protected and can ask again.
  - [src/components/GuestDataHint.tsx](src/components/GuestDataHint.tsx) (on Practice, Words and Grammar) suggests signing in or a backup file once a guest has 20 words or 50 answers (`HINT_WORDS`, `HINT_ANSWERS`). «Не зараз» hides it for good on the device (`lexo.guestHint`). It is not shown to a device with an owner; without sign-in in the build it gives only the backup advice and rests for 30 days after a backup (`lexo.backupAt`).
  - Backup file ([src/lib/store/backup.ts](src/lib/store/backup.ts), pure; [src/lib/backupFile.ts](src/lib/backupFile.ts)): `lexo-backup-<date>.json` = `{ format: 'lexo-backup', version: 1, schema, exported, collections: { words, tags, progress, reviews, answers }, device }` with tombstones; `device` carries `lexo.placement`, `lexo.reading` and `lexo.writing.cards`. Restoring validates the file (another file, a newer `version` or `schema`, malformed records skipped and counted), merges record by record (newer `u` wins) with `{ local: true }`, and sets a device key only where the device has none. Bump `BACKUP_VERSION` when the layout changes.
- Other hooks and utilities:
  - `useFocusMode` hides the nav and header on phones during practice.
  - `useTitle` sets the tab title.
  - British or American English is a per-browser choice (`lib/accent.ts`, Account page). The browser voice, Wiktionary's recording and transcription picks, and the LanguageTool variant all follow it.
  - Speech uses the browser's Web Speech API ([src/lib/speech.ts](src/lib/speech.ts)). The word list registers each word's `audio_url` (`setRecordings`), so `speak(term)` plays the real recording when there is one. Safari cannot play Ogg Vorbis, so it falls back to the synthetic voice.
- Vendor chunks (react, supabase for the import screen, data) are split in `vite.config.ts` through `rolldownOptions.output.codeSplitting.groups`.
- Small per-device preferences are stored in `localStorage` under keys prefixed `lexo.`.
- Theme ([src/lib/theme.ts](src/lib/theme.ts), Account → Вигляд): dark (default), light or system. An inline script in `index.html` sets `data-theme` before the first paint. The light theme works by redefining colour variables in [src/index.css](src/index.css): `--color-white` becomes the ink colour, so `text-white/55` stays secondary text in both themes. Use `bg-panel` for opaque sheets, `text-on-accent` on accent buttons and `text-warn` for amber; do not hard-code hex colours in components.
- Ukrainian plurals go through `plural` / `count` in [src/lib/plural.ts](src/lib/plural.ts), for example `count(n, WORD)` gives «1 слово», «3 слова», «5 слів». Do not hard-code «слів».
- Filter pills use the `chip` utility with `data-on={selected}` ([src/index.css](src/index.css)). The `chip-row` utility scrolls sideways on phones and wraps on wider screens.

## Conventions

- **Content must be original.** External sites such as test-english.com may be used as a topic map, but do not copy their text or examples.
- **Line endings:** content files use CRLF. Keep them when editing with scripts.
- **README:** keep the content section of [README.md](README.md) roughly in sync when adding articles or exercise types.
