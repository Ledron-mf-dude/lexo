/**
 * Turning the text read from a picture of a word list into words: "1. apple — яблуко", a table with columns,
 * transcriptions and example sentences. Pure functions with no browser APIs, so they can be run in Node.
 */

/** One cell of a line: a column of a table, or the whole line when it has no columns. */
export interface Cell {
  text: string
  /** Recognition confidence 0–100 (100 for text that was not recognised from a picture). */
  conf: number
}

export type OcrLine = Cell[]

export interface Candidate {
  term: string
  /** Read from the picture next to the word; empty when the picture has only English. */
  translation: string
  /** A sentence from an «example» column, when the picture has one. */
  example: string
  /** The recognition was unsure about this word: the user should check it. */
  uncertain: boolean
}

/** Below this the word is marked «перевірте». */
export const LOW_CONFIDENCE = 65

const MAX_TERM_WORDS = 7
const CYRILLIC = /[Ѐ-ӿ]/g
const ENGLISH_LETTERS = /[A-Za-z]/g
// German and Spanish words have letters with diacritics (Straße, canción): they count as Latin too.
const LATIN_LETTERS = /[A-Za-zÀ-ÖØ-öø-ÿ]/g
/** The letters of the list's language; set by `parseWordLines` for one call (the module keeps no other state). */
let LATIN = ENGLISH_LETTERS
/** German nouns are written with a capital, which is kept. */
let keepCase = false

const count = (s: string, re: RegExp) => s.match(re)?.length ?? 0

// With English and Ukrainian models together, letters that look the same are often read in the wrong script.
const TO_LATIN: Record<string, string> = { а: 'a', с: 'c', е: 'e', і: 'i', о: 'o', р: 'p', х: 'x', у: 'y', А: 'A', В: 'B', С: 'C', Е: 'E', Н: 'H', І: 'I', К: 'K', М: 'M', О: 'O', Р: 'P', Т: 'T', Х: 'X' }
const TO_CYRILLIC = Object.fromEntries(Object.entries(TO_LATIN).map(([cyr, lat]) => [lat, cyr]))

function fixScript(word: string, kind: 'lat' | 'cyr'): string {
  const map = kind === 'lat' ? TO_LATIN : TO_CYRILLIC
  return word.replace(kind === 'lat' ? /[Ѐ-ӿ]/g : /[A-Za-z]/g, (ch) => map[ch] ?? ch)
}

type Kind = 'lat' | 'cyr' | 'other'

function kindOf(word: string): Kind {
  const cyr = count(word, CYRILLIC)
  const lat = count(word, LATIN)
  if (cyr === 0 && lat === 0) return 'other'
  return cyr > lat ? 'cyr' : 'lat'
}

// International phonetic alphabet letters: a bracketed or slashed group that has one is a transcription.
const IPA = /[ˈˌːəɪɛæʃʒŋθðʊɔɑʌɒɜɡ]/
const POS = /\(\s*(?:v|n|adj|adv|prep|conj|pron|phr\.? ?v|noun|verb|adjective|adverb|preposition|conjunction|pronoun)\.?\s*\)/gi

/** Removes what is not part of the word: transcription, part-of-speech marks, a leading number or bullet. */
function strip(text: string): string {
  return text
    .replace(/\[[^\]]*\]/g, ' ')
    .replace(/\/[^/]{1,40}\//g, (m) => (IPA.test(m) ? ' ' : m))
    .replace(POS, ' ')
    .replace(/^\s*(?:\(?\d{1,3}[.,):]|[lI|!]\s?[.,)]\s|\d{1,3}\s+(?=\S)|[•·*▪●○■□►▶→]|[-–—]\s)\s*/, '')
    .replace(/[’‘`´]/g, "'")
    .replace(/\s+/g, ' ')
    .trim()
}

// A spaced dash, an equals sign, a bar or a colon followed by a space separates the word from its translation.
const SEPARATOR = /\s+[-–—−]+\s+|\s*[–—−]\s*|\s*[|=]\s*|:\s+/

interface Run {
  kind: 'lat' | 'cyr'
  text: string
  conf: number
  /** Letters were replaced by look-alikes: the word should be checked. */
  fixed?: boolean
}

/** The runs of one script in a piece of text: "apple яблуко" -> [apple][яблуко]. Digits and punctuation stay with the run before. */
function runsOf(piece: string, conf: number): Run[] {
  const runs: Run[] = []
  const words = piece.split(' ').filter(Boolean)
  words.forEach((word, i) => {
    let kind = kindOf(word)
    const last = runs.at(-1)
    // A lone letter inside Ukrainian text is a Ukrainian letter read as a Latin one ("брати участь y"), and a lone "3"
    // before a Ukrainian word is «з».
    if (kind === 'lat' && last?.kind === 'cyr' && word.length === 1 && TO_CYRILLIC[word]) kind = 'cyr'
    // The same the other way round: "It is а big challenge" has a Cyrillic «а» between English words.
    if (kind === 'cyr' && last?.kind === 'lat' && word.length === 1 && TO_LATIN[word] && words[i + 1] && kindOf(words[i + 1]) === 'lat') kind = 'lat'
    if (kind === 'other' && word === '3' && !last && words[i + 1] && kindOf(words[i + 1]) === 'cyr') {
      runs.push({ kind: 'cyr', text: 'з', conf })
      return
    }
    if (kind === 'other') {
      if (last) last.text += ' ' + word
      return
    }
    const fixed = fixScript(word, kind)
    if (last && last.kind === kind) last.text += ' ' + fixed
    else runs.push({ kind, text: fixed, conf })
  })
  return runs
}

function tidyEdges(s: string): string {
  const t = s.replace(/^[\s"'“”«».,;:!?¿¡\-–—]+/, '').replace(/[\s"'“”«».,;:!?\-–—]+$/, '').trim()
  // A bracket cut off by the edge of the cell ("(formal") is noise; a balanced pair is a note and stays.
  return count(t, /\(/g) === count(t, /\)/g) ? t : t.replace(/[()]/g, '').trim()
}

/** Lower case, except for abbreviations (UK, TV). */
const normalizeTerm = (s: string) => (keepCase || /^[A-Z]{2,}$/.test(s) ? s : s.toLowerCase())

/**
 * An English run that is a whole sentence. After a word it is the «example» column; at the start of a line a short
 * sentence ("How are you?") is a phrase to learn, and only a long one is dropped.
 */
function isSentence(text: string, afterWord: boolean): boolean {
  const words = text.split(' ').length
  if (!afterWord) return words >= 7
  return words >= 5 || (words >= 3 && /[.!?]$/.test(text))
}

/**
 * A transcription column. A well-read one is removed by `strip`; a misread one ("[o'tfizv/") has lost its phonetic
 * letters, but it still starts or ends with a slash or a bracket, which a word never does.
 */
const isTranscription = (text: string) => /^[/[]/.test(text.trim()) || /[/\]]$/.test(text.trim())

// Cyrillic letters that the Ukrainian model puts in place of Latin ones: "оп time" is "on time", "діє" is "die".
const LOOKALIKE: Record<string, string> = {
  а: 'a', в: 'b', г: 'r', д: 'd', е: 'e', є: 'e', и: 'u', і: 'i', ї: 'i', к: 'k', м: 'm', н: 'h', о: 'o', п: 'n', р: 'p', с: 'c', т: 't', у: 'y', х: 'x', ь: 'b',
  А: 'A', В: 'B', Е: 'E', І: 'I', К: 'K', М: 'M', Н: 'H', О: 'O', Р: 'P', С: 'C', Т: 'T', Х: 'X',
}

/**
 * The first piece of «word – translation» is the English word, and a Cyrillic letter in it is a misread: when
 * every Cyrillic letter has a Latin look-alike, the piece is English ("оп time" -> "on time", "діє" -> "die"). A piece
 * with a letter that has none (я, б, л, ю…) is real Ukrainian or Russian text.
 * Next to an English word only a short Cyrillic word counts ("корова" is a translation that has no separator), and a
 * piece in Cyrillic alone counts only when the caller knows it is the word and not its translation.
 */
function englishLike(piece: string, cyrillicOnlyOk: boolean): { text: string; changed: boolean } | null {
  const words = piece.split(' ').filter(Boolean)
  const hasLatin = words.some((w) => kindOf(w) === 'lat')
  if (!hasLatin && !cyrillicOnlyOk) return null
  let changed = false
  const out: string[] = []
  for (const word of words) {
    if (hasLatin && kindOf(word) === 'cyr' && count(word, CYRILLIC) > 3) return null
    if (!hasLatin && count(word, CYRILLIC) > 6) return null
    const mapped = word.replace(/[\u0400-\u04FF]/g, (ch) => LOOKALIKE[ch] ?? ch)
    if (/[\u0400-\u04FF]/.test(mapped)) return null
    if (mapped !== word) changed = true
    out.push(mapped)
  }
  const text = out.join(' ')
  return count(text, LATIN) >= 2 ? { text, changed } : null
}

/** «call (sb.) back» is «call sb back», «take (one's) time» is «take one's time»: the placeholders the dictionary uses. */
function placeholders(term: string): string {
  return term
    .replace(/\(\s*(one's|sb|sth|smb|smth)\.?\s*\)/gi, (_, w: string) => ({ smb: 'sb', smth: 'sth' })[w.toLowerCase()] ?? w.toLowerCase())
    .replace(/\b(sb|sth|smb|smth)\.(?=\s|$)/gi, (_, w: string) => ({ smb: 'sb', smth: 'sth' })[w.toLowerCase()] ?? w.toLowerCase())
    .replace(/\s+/g, ' ')
    .trim()
}

export interface ParseOptions {
  /** Take the translation printed in the picture. Off: only the English words are read and everything in Cyrillic is ignored. */
  translations?: boolean
  /**
   * The language of the words (lib/lang.ts code), English by default. German and Spanish count letters with
   * diacritics as Latin, and German keeps the capital of a noun. The rest of the rules are the same.
   */
  lang?: string
  /**
   * The reader's language is written in Latin letters too (English, German, Spanish), so the script cannot tell a
   * word from its translation: each line gives one word, the first piece of it (before a separator, or the first
   * column), and the rest of the line is skipped except a sentence after the word, which is its example.
   * `translations` is ignored then (nothing is taken as a translation). Off (the default): the translations are in
   * Cyrillic (a Ukrainian reader) and are told apart by their script.
   */
  oneWordPerLine?: boolean
}

interface Entry extends Candidate {
  cell: number
}

/** One word per line, for a reader whose language is written in Latin letters too (`oneWordPerLine`). */
function parseLineLatin(line: OcrLine): Candidate[] {
  const cells = line.filter((c) => /[\p{L}]/u.test(c.text) && !isTranscription(c.text))
  let word: Candidate | null = null
  // The first piece of the line with letters is the word; if it is not a valid one, the line gives nothing.
  let tried = false
  for (const cell of cells) {
    for (const piece of strip(cell.text).split(SEPARATOR).map((p) => p.trim()).filter(Boolean)) {
      for (const run of runsOf(piece, cell.conf)) {
        if (run.kind !== 'lat') continue
        if (word) {
          // Only an example sentence is taken after the word; a translation or anything else is skipped.
          if (!word.example && isSentence(run.text, true)) word.example = run.text.replace(/^[\s"'“”«»]+|[\s"'“”«»]+$/g, '').replace(/\s+([.,;!?])/g, '$1')
          continue
        }
        if (tried) return []
        tried = true
        if (isSentence(run.text, false)) return []
        const text = tidyEdges(run.text)
        const marks = text.replace(/[|~^_{}<>\\@#$%*=¢©®™]/g, '')
        const term = placeholders(marks.replace(/(?<=[A-Za-z])[015](?=[A-Za-z])/g, (d) => ({ '0': 'o', '1': 'l', '5': 's' })[d]!))
        const odd = /'/.test(term) && !/(n't|'s|'re|'ve|'ll|'d|'m)\b/i.test(term.replace(/\bone's\b/g, ''))
        const candidate: Candidate = { term: normalizeTerm(term), translation: '', example: '', uncertain: run.conf < LOW_CONFIDENCE || term !== text || odd }
        if (!valid(candidate)) return []
        word = candidate
      }
      // The rest of the word's piece (and of its cell) is its translation: skipped.
      if (word) break
    }
  }
  return word ? [word] : []
}

function parseLine(line: OcrLine, keepTranslations: boolean): Candidate[] {
  // A cell that holds only a number, a bullet or a dash is layout, not content.
  const cells = line.filter((c) => /[\p{L}]/u.test(c.text) && !isTranscription(c.text))
  const out: Entry[] = []
  let waiting = '' // Ukrainian text that came before the English word it belongs to ("яблуко — apple")

  cells.forEach((cell, ci) => {
    let foundEnglish = false
    const pieces = strip(cell.text).split(SEPARATOR).map((p) => p.trim()).filter(Boolean)
    for (const [pi, piece] of pieces.entries()) {
      // Without translations a cell is «number, word, then whatever the translation is»: nothing after the word is read.
      if (foundEnglish && !keepTranslations) break
      // «діє - умирать»: Cyrillic on both sides of the dash, so the left one is the misread English word. «кіт - cat» is not.
      const cyrillicOnlyOk = pi === 0 && pieces.length > 1 && count(pieces[1], LATIN) === 0
      const english = foundEnglish ? null : englishLike(piece, cyrillicOnlyOk)
      const runs: Run[] = english ? [{ kind: 'lat', text: english.text, conf: cell.conf, fixed: english.changed }] : runsOf(piece, cell.conf)
      if (english) foundEnglish = true

      for (const run of runs) {
        if (run.kind === 'cyr') {
          if (!keepTranslations) continue
          const text = tidyEdges(run.text)
          const last = out.at(-1)
          // A translation belongs to the word before it in the same cell or in the cell next to it (a table column).
          if (last && !last.translation && ci - last.cell <= 1) last.translation = text
          else if (!last) waiting = waiting ? `${waiting} ${text}` : text
          continue
        }
        if (isSentence(run.text, out.length > 0)) {
          const last = out.at(-1)
          if (last && !last.example) last.example = run.text.replace(/^[\s"'“”«»]+|[\s"'“”«»]+$/g, '').replace(/\s+([.,;!?])/g, '$1')
          continue
        }
        const text = tidyEdges(run.text)
        // Stray marks from the recognition ("apple|", "ap~ple") are dropped and the word is flagged.
        const marks = text.replace(/[|~^_{}<>\\@#$%*=¢©®™]/g, '')
        // A digit between letters is a letter misread: "c0w" is "cow".
        const term = placeholders(marks.replace(/(?<=[A-Za-z])[015](?=[A-Za-z])/g, (d) => ({ '0': 'o', '1': 'l', '5': 's' })[d]!))
        // An apostrophe that is not a contraction (e'baendan) is usually a transcription whose brackets were lost.
        const odd = /'/.test(term) && !/(n't|'s|'re|'ve|'ll|'d|'m)\b/i.test(term.replace(/\bone's\b/g, ''))
        out.push({
          term: normalizeTerm(term),
          translation: waiting,
          example: '',
          uncertain: run.conf < LOW_CONFIDENCE || term !== text || odd || Boolean(run.fixed),
          cell: ci,
        })
        waiting = ''
      }
    }
  })
  return out.map(({ cell: _cell, ...c }) => c).filter(valid)
}

function valid(c: Candidate): boolean {
  const letters = count(c.term, LATIN)
  return letters >= 2 && c.term.split(' ').length <= MAX_TERM_WORDS && !/\d/.test(c.term)
}

/** Words and translations from the lines of a picture, without repeats (the first translation wins). */
export function parseWordLines(lines: OcrLine[], options: ParseOptions = {}): Candidate[] {
  const lang = options.lang ?? 'en'
  LATIN = lang === 'en' ? ENGLISH_LETTERS : LATIN_LETTERS
  keepCase = lang === 'de'
  const byTerm = new Map<string, Candidate>()
  for (const line of lines) {
    for (const c of options.oneWordPerLine ? parseLineLatin(line) : parseLine(line, options.translations ?? true)) {
      const old = byTerm.get(c.term)
      if (!old) byTerm.set(c.term, c)
      else {
        old.translation ||= c.translation
        old.example ||= c.example
        old.uncertain &&= c.uncertain
      }
    }
  }
  return [...byTerm.values()]
}

/** The same for plain text: one line per row, tabs between columns. */
export function parseWordText(text: string, options: ParseOptions = {}): Candidate[] {
  return parseWordLines(text.split(/\r?\n/).map((line) => line.split('\t').map((t) => ({ text: t, conf: 100 }))), options)
}
