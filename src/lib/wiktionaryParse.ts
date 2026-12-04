/**
 * Reading an entry of English Wiktionary from its wikitext: the section of one language, the transcription, the
 * recordings and the parts of speech (German and Spanish nouns: lib/wiktionaryNouns.ts). Pure: no browser APIs, so it
 * can be checked in Node against saved pages. lib/wiktionary.ts fetches the pages and binds these to the study language.
 */

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** The text of the `==<Language>==` section, or null when the page has none. */
export function languageSection(wikitext: string, language: string): string | null {
  const m = wikitext.match(new RegExp(String.raw`(?:^|\n)==\s*${escapeRe(language)}\s*==[ \t]*\n([\s\S]*?)(?=\n==[^=]|$)`))
  return m ? m[1] : null
}

export interface Ipa {
  ipa: string
  /** The accent or region note (`a=UK`), for picking a variety. */
  accent: string
}

export interface Recording {
  file: string
  /** Everything else the template says about it (region, speaker). */
  describe: string
}

export const POS_HEADINGS =
  'Noun|Verb|Adjective|Adverb|Phrase|Idiom|Proverb|Prepositional phrase|Preposition|Conjunction|Interjection|Pronoun|Determiner|Numeral|Particle|Contraction'

export interface Pronunciation {
  ipas: Ipa[]
  audios: Recording[]
  /** Part-of-speech headings in the order they appear, lowercased, without repeats. */
  pos: string[]
}

/** Transcriptions, recordings and parts of speech of a language section (`code`: `en`, `de`, `es`). */
export function parsePronunciation(section: string, code: string): Pronunciation {
  const ipas = [...section.matchAll(new RegExp(String.raw`\{\{IPA\|${code}\|([^}]+)\}\}`, 'g'))].flatMap((m) => {
    const parts = m[1].split('|')
    const accent = parts.find((p) => (code === 'en' ? p.startsWith('a=') : /^a{1,2}=/.test(p))) ?? ''
    const ipa = parts.find((p) => /^[/[]/.test(p))
    return ipa ? [{ ipa, accent }] : []
  })
  const audios: Recording[] = [...section.matchAll(new RegExp(String.raw`\{\{audio\|${code}\|([^|}]+)([^}]*)\}\}`, 'g'))].map((m) => ({ file: m[1].trim(), describe: m[2] }))
  // Spanish pages give their recordings inside the pronunciation template: {{es-pr|+<audio:File.wav<a:Spain>>}}.
  for (const t of section.matchAll(/\{\{es-pr\b[^{}]*\}\}/g))
    for (const m of t[0].matchAll(/<audio:([^<>]+?)(?:<a:([^<>]*)>)?>/g)) audios.push({ file: m[1].trim(), describe: m[2] ?? '' })
  const pos = [...new Set([...section.matchAll(new RegExp(`\\n={3,5}\\s*(${POS_HEADINGS})\\s*={3,5}`, 'g'))].map((m) => m[1].toLowerCase()))]
  return { ipas, audios, pos }
}

/** A pronunciation template that writes the transcription itself (`{{es-pr}}`, `{{de-IPA}}`), to expand when no IPA is written out. */
export function pronunciationTemplate(section: string, code: string): string | null {
  if (code !== 'de' && code !== 'es') return null
  return section.match(code === 'es' ? /\{\{es-pr\b[^{}]*\}\}/ : /\{\{de-IPA\b[^{}]*\}\}/)?.[0] ?? null
}

/** The first phonemic transcription in the HTML a pronunciation template expands to. */
export function ipaFromExpanded(html: string): string | null {
  return html.match(/class="IPA[^"]*">(\/[^<]+\/)</)?.[1] ?? html.match(/class="IPA[^"]*">(\[[^<]+\])</)?.[1] ?? null
}
