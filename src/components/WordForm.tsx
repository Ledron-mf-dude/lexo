import { useEffect, useState, type FormEvent } from 'react'
import type { WordInput } from '../lib/queries'
import { playRecording, speak } from '../lib/speech'
import { lookupOnline, posLabel, type OnlineEntry } from '../lib/wiktionary'
import { BUILT_IN, loadTopicDictionary, suggestTags, tagLabel, type TopicDictionary } from '../lib/tagTaxonomy'
import { t } from '../i18n'
import { fillFor, loadWordDetails, type DetailsDictionary } from '../lib/wordDetails'
import { langConfig, studyLang } from '../lib/lang'
import { hasArticles, splitTerm } from '../lib/study'
import CharBar from './CharBar'
import TagInput from './TagInput'

interface Props {
  initial?: WordInput
  suggestions: string[]
  saving: boolean
  error: string | null
  onSubmit: (input: WordInput) => void
  onCancel: () => void
}

const empty: WordInput = { term: '', translation: '', definition: '', example: '', tagNames: [] }

export default function WordForm({ initial, suggestions, saving, error, onSubmit, onCancel }: Props) {
  const [form, setForm] = useState<WordInput>(initial ?? empty)
  const [dict, setDict] = useState<TopicDictionary | null>(null)
  const [details, setDetails] = useState<DetailsDictionary | null>(null)

  // Wiktionary entry for the typed word: looked up a moment after typing stops, kept only while the term still matches.
  const [online, setOnline] = useState<{ term: string; entry: OnlineEntry | null } | null>(null)
  const term = form.term.trim()
  // «der Tisch, -e» typed as the term: the dictionaries are asked about «Tisch» (it is split on saving, lib/queries.ts).
  const split = hasArticles && !form.article ? splitTerm(term) : null
  const lookupTerm = split?.term ?? term
  /** Which study-language field the letter bar sits under (German, Spanish). */
  const [typing, setTyping] = useState<'term' | 'example'>('term')

  useEffect(() => {
    loadTopicDictionary().then(setDict, () => {})
    loadWordDetails().then(setDetails, () => {})
  }, [])

  useEffect(() => {
    if (lookupTerm.length < 2 || !navigator.onLine) return
    let live = true
    const timer = setTimeout(() => {
      lookupOnline(lookupTerm).then(
        (entry) => live && setOnline({ term: lookupTerm, entry }),
        () => {}, // offline or Wiktionary unavailable: the form works as before
      )
    }, 600)
    return () => {
      live = false
      clearTimeout(timer)
    }
  }, [lookupTerm])

  const entry = online?.term === lookupTerm ? online.entry : null
  // A changed word keeps nothing of the old one's pronunciation.
  const sameWord = term === (initial?.term ?? '').trim()
  const ipa = (sameWord && form.ipa) || entry?.ipa || ''
  const pos = (sameWord && form.pos) || entry?.pos || ''
  const audio = (sameWord && form.audio_url) || entry?.audio || ''
  // Gender and plural of a German or Spanish noun: the user's choice, else what the typed term says («der Tisch, -e»),
  // else Wiktionary's. Shown in the fields, so a wrong guess is seen and changed before saving.
  const article = form.article ?? split?.article ?? (sameWord ? undefined : entry?.article) ?? ''
  const plural = form.plural ?? split?.plural ?? (sameWord ? undefined : entry?.plural) ?? ''

  // Empty definition or example: the built-in dictionary (plain English) first, Wiktionary for the rest. Filled only on a tap.
  const local = details && term ? fillFor(form, details) : null
  const fill = {
    definition: local?.definition ?? (!form.definition.trim() ? (entry?.definition ?? undefined) : undefined),
    example: local?.example ?? (!form.example.trim() ? (entry?.example ?? undefined) : undefined),
  }
  const fromWiktionary = (!local?.definition && fill.definition) || (!local?.example && fill.example)

  // Tags that fit the word (known words from the topic dictionary, others by their shape), minus those already added.
  const suggested = form.term.trim() ? suggestTags(form.term, dict).filter((n) => !form.tagNames.includes(n)) : []
  const allNames = [...new Set([...suggestions, ...Object.values(BUILT_IN).map((tag) => tag.name)])]

  function set<K extends keyof WordInput>(key: K, value: WordInput[K]) {
    setForm((f) => ({ ...f, [key]: value }))
  }

  // Transcription, part of speech and recording are not the user's writing: they are saved with the word without asking.
  function submit(e: FormEvent) {
    e.preventDefault()
    onSubmit({ ...form, ...(split && { term: split.term }), ipa, pos, audio_url: audio, ...(hasArticles && { article, plural: article ? plural : '' }) })
  }

  return (
    <div className="dialog-backdrop" onClick={onCancel}>
      <form
        onSubmit={submit}
        onClick={(e) => e.stopPropagation()}
        className="dialog max-w-lg space-y-3"
      >
        <h2 className="text-xl font-light">{initial?.id ? t('wordForm.editTitle') : t('wordForm.newTitle')}</h2>
        <input
          required
          autoFocus
          placeholder={hasArticles ? t('wordForm.termWithArticle', { article: langConfig.articles?.[0] ?? '' }) : t('wordForm.term')}
          value={form.term}
          onChange={(e) => set('term', e.target.value)}
          onFocus={() => setTyping('term')}
          lang={studyLang}
          className="field"
        />
        {typing === 'term' && <CharBar className="mx-0! px-0!" />}
        {hasArticles && (
          <div className="flex gap-2">
            <select value={article} onChange={(e) => set('article', e.target.value)} aria-label={t('wordForm.gender')} className="field w-auto shrink-0">
              <option value="">{t('wordForm.notNoun')}</option>
              {langConfig.articles?.map((a) => (
                <option key={a} value={a}>
                  {a}
                </option>
              ))}
            </select>
            {article && (
              <input
                placeholder={t('wordForm.pluralPlaceholder')}
                value={plural}
                onChange={(e) => set('plural', e.target.value)}
                onFocus={() => setTyping('term')}
                lang={studyLang}
                aria-label={t('wordForm.plural')}
                className="field min-w-0 flex-1"
              />
            )}
          </div>
        )}
        <input
          required
          placeholder={t('wordForm.translation')}
          value={form.translation}
          onChange={(e) => set('translation', e.target.value)}
          className="field"
        />
        {(ipa || pos || audio) && (
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-white/55">
            {ipa && <span className="font-mono text-white/70">{ipa}</span>}
            {pos && <span className="text-white/55">{posLabel(pos)}</span>}
            <button
              type="button"
              onClick={() => (audio ? playRecording(audio, term) : speak(term))}
              className="rounded-full px-2 py-0.5 text-accent hover:bg-accent/10"
              aria-label={t('wordForm.listenLabel', { term })}
            >
              ▶ {audio ? t('wordForm.recording') : t('wordForm.listen')}
            </button>
            {entry && (
              <a href={entry.page} target="_blank" rel="noreferrer" className="ml-auto text-xs text-white/50 hover:text-white/60">
                Wiktionary · CC BY-SA
              </a>
            )}
          </div>
        )}
        {(fill.definition || fill.example) && (
          <button
            type="button"
            onClick={() => setForm((f) => ({ ...f, definition: fill.definition ?? f.definition, example: fill.example ?? f.example }))}
            className="text-left text-sm text-accent hover:underline"
          >
            {t('wordForm.fill', {
              what: fill.definition && fill.example ? 'both' : fill.definition ? 'definition' : 'example',
              from: fromWiktionary ? (local ? 'both' : 'wiktionary') : 'dictionary',
            })}
          </button>
        )}
        <textarea
          rows={2}
          placeholder={t('wordForm.definition', { lang: studyLang })}
          value={form.definition}
          onChange={(e) => set('definition', e.target.value)}
          className="field"
        />
        <textarea
          rows={2}
          placeholder={t('wordForm.example')}
          value={form.example}
          onChange={(e) => set('example', e.target.value)}
          onFocus={() => setTyping('example')}
          lang={studyLang}
          className="field"
        />
        {typing === 'example' && <CharBar className="mx-0! px-0!" />}
        <textarea
          rows={2}
          placeholder={t('wordForm.note')}
          value={form.note ?? ''}
          onChange={(e) => set('note', e.target.value)}
          className="field"
        />

        <TagInput value={form.tagNames} onChange={(tags) => set('tagNames', tags)} suggestions={allNames} />
        {suggested.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 text-sm">
            <span className="text-xs text-white/55">{t('wordForm.suggested')}</span>
            {suggested.map((name) => (
              <button
                key={name}
                type="button"
                onClick={() => set('tagNames', [...form.tagNames, name])}
                className="rounded-full border border-dashed border-accent/40 px-2.5 py-0.5 text-xs text-accent/90 hover:bg-accent/10"
              >
                + {tagLabel(name)}
              </button>
            ))}
          </div>
        )}
        {error && <p className="text-sm text-bad">{error}</p>}
        <div className="flex justify-end gap-2 pt-2">
          <button type="button" onClick={onCancel} className="btn-ghost">
            {t('wordForm.cancel')}
          </button>
          <button disabled={saving} className="btn-primary">
            {saving ? t('wordForm.saving') : t('wordForm.save')}
          </button>
        </div>
      </form>
    </div>
  )
}
