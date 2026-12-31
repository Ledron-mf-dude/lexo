# Built-in word dictionaries: source files

`scripts/dict/<lang>-<level>.json` are the sources of the built-in dictionaries of German (`de`) and Spanish (`es`).
`node scripts/build-dict.ts <lang>` checks them and writes `src/content/<lang>/wordTopics.json`, `wordDetails.json`
and `wordLevels.json` (keyed by the lowercased term). English keeps its three hand-made files.

## Format

A file is a JSON array, one word per line:

```json
[
  { "t": "Tisch", "tags": "HO", "d": "ein Möbelstück mit einer Platte und Beinen, an dem man isst oder arbeitet", "e": "Das Essen steht schon auf dem Tisch." },
  { "t": "sich freuen", "tags": "EM", "d": "froh sein, weil etwas Schönes passiert", "e": "Ich freue mich auf das Wochenende." }
]
```

- `t`: the word as a learner saves it in their dictionary.
  - A noun **without its article** (the article is a separate field in the app): `Tisch`, `canción`. German nouns
    keep their capital. Singular, unless the word is used only in the plural (`Eltern`, `gafas`).
  - A verb in the infinitive; a reflexive verb with its pronoun (`sich freuen`, `levantarse`); a verb with a fixed
    preposition may be written with it (`warten auf`, `depender de`).
  - Adjectives in the base form (Spanish: masculine singular). Short fixed phrases are welcome (`zum Beispiel`,
    `de repente`, `Wie geht's?`, `¿Qué tal?`).
  - No proper names, no numbers above twenty, no words that are the same in every language and need no learning.
- `tags`: one code, at most two (space-separated), from the list below. Pick the topic a learner would look for.
- `d`: a short definition **in the study language**, in words simpler than the word itself, at the level of the word
  (an A1 word is explained with A1 words). It must **not contain the word** or a word of the same root, because the
  exercise «word ↔ definition» would become trivial. No translation into another language. No final full stop.
  For a noun the definition is a noun phrase, for a verb an infinitive phrase, for an adjective an adjective phrase.
- `e`: one natural example sentence of 4–12 words that **contains the word**: a noun in the singular in a common
  case, a verb in a simple finite form or the infinitive, an adjective in any regular form. Avoid forms that are hard
  to recognise (strong irregular forms, a separable verb split in two) when a plain form is natural; when the split
  form is the natural one, that is fine. The sentence must make the meaning clear and fit the level.

## Tag codes

Topics: `EM` feelings and emotions · `CH` character · `AP` appearance · `RE` people and relationships ·
`HE` health and body · `SP` sport · `FO` food · `HO` home and household · `CI` city and transport · `TR` travel ·
`NA` nature and weather · `GE` geography · `WO` work and career · `MO` money and shopping · `ED` studying ·
`IT` technology · `ME` films, games, stories · `AR` art and culture · `SO` society · `TH` thoughts and reasoning ·
`CO` communication · `TI` time · `QU` quantity and measures · `LE` leisure and hobbies · `DE` description and
evaluation · `BV` basic verbs.

Kinds of expression: `EX` fixed expressions · `PH` conversational phrases · `LI` linking words ·
`MD` modal verbs · `PR` with a preposition · `CM` comparison. (`PV`, `GR` and `SE` are not used here.)

## Rules

- Original text only: write your own definitions and examples; do not copy a dictionary.
- The level is the project's own estimate of when a learner usually meets the word (CEFR A1–C2), not an official list.
- Standard German of Germany; Spanish of Spain. New spelling rules.
- A word appears once; if it has two common meanings, define the more frequent one.
- UTF-8, LF or CRLF, one entry per line, valid JSON.
