import { useMemo, useState } from 'react'
import { hasArticles, pluralOf } from '../lib/study'
import { Link, useLocation } from 'react-router-dom'
import AddFromImageDialog from '../components/AddFromImageDialog'
import AddFromTextDialog from '../components/AddFromTextDialog'
import FillDetailsCard from '../components/FillDetailsCard'
import PronunciationCard from '../components/PronunciationCard'
import ImportDialog from '../components/ImportDialog'
import WordForm from '../components/WordForm'
import SelectMenu from '../components/SelectMenu'
import SpeakButton from '../components/SpeakButton'
import { posLabel } from '../lib/wiktionary'
import { levelOf, NO_LEVEL, useWordLevels, WORD_LEVELS, type LevelFilter } from '../lib/wordLevels'
import TagPicker from '../components/TagPicker'
import { useDeleteWord, useProgress, useSaveWord, useTags, useWords, type WordInput, type WordWithTags } from '../lib/queries'
import { HARD_ERRORS } from '../lib/session'
import { useTitle } from '../lib/useTitle'
import type { Progress } from '../types'
import { t, type MessageKey } from '../i18n'
import { tagLabel } from '../lib/tagTaxonomy'

type Status = 'new' | 'due' | 'hard' | 'learning' | 'known'

const STATUS: Record<Status, { dot: string; text: string }> = {
  new: { dot: 'border border-white/30', text: 'text-white/60' },
  due: { dot: 'bg-accent', text: 'text-accent' },
  hard: { dot: 'bg-bad', text: 'text-bad' },
  learning: { dot: 'bg-white/40', text: 'text-white/55' },
  known: { dot: 'bg-good', text: 'text-good' },
}

const statusLabel = (s: Status) => t(`words.status.${s}` as MessageKey)

const FILTERS: (Status | null)[] = [null, 'new', 'due', 'learning', 'hard', 'known']

/** "Known" is the same threshold as a mature card in statistics: an interval of three weeks or more. */
function statusOf(p: Progress | undefined, now: number): Status {
  if (!p || p.last_reviewed === null) return 'new'
  if (p.error_count >= HARD_ERRORS) return 'hard'
  if (new Date(p.due_at).getTime() <= now) return 'due'
  return p.interval_days >= 21 ? 'known' : 'learning'
}

/** Status of every word as of now (recomputed when the words or the progress change). */
function statuses(words: WordWithTags[], progress: Progress[]): Map<string, Status> {
  const now = Date.now()
  const byWord = new Map(progress.map((p) => [p.word_id, p]))
  return new Map(words.map((w) => [w.id, statusOf(byWord.get(w.id), now)]))
}

// Rendering 1000+ glass cards at once is slow on a phone: the list grows by a page at a time.
const PAGE = 100

export default function Words() {
  useTitle(t('words.title'))
  const words = useWords()
  const tags = useTags()
  const progress = useProgress()
  const save = useSaveWord()
  const remove = useDeleteWord()

  const [query, setQuery] = useState('')
  // The Tags page can open this list already filtered (router state).
  const startTag = (useLocation().state as { tagId?: string } | null)?.tagId
  const [activeTags, setActiveTags] = useState<string[]>(startTag ? [startTag] : [])
  const [status, setStatus] = useState<Status | null>(null)
  const [level, setLevel] = useState<LevelFilter | null>(null)
  const levels = useWordLevels()
  const [limit, setLimit] = useState(PAGE)
  const [editing, setEditing] = useState<WordInput | 'new' | null>(null)
  const [importing, setImporting] = useState(false)
  const [fromText, setFromText] = useState(false)
  const [fromImage, setFromImage] = useState(false)
  const [open, setOpen] = useState<string | null>(null) // word shown with details

  const tagById = useMemo(() => new Map((tags.data ?? []).map((t) => [t.id, t])), [tags.data])
  const statusById = useMemo(() => statuses(words.data ?? [], progress.data ?? []), [words.data, progress.data])

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase()
    return (words.data ?? []).filter(
      (w) =>
        (activeTags.length === 0 || w.tagIds.some((id) => activeTags.includes(id))) &&
        (status === null || statusById.get(w.id) === status) &&
        (level === null || (levelOf(w.term, levels) ?? NO_LEVEL) === level) &&
        (q === '' || w.term.toLowerCase().includes(q) || w.translation.toLowerCase().includes(q)),
    )
  }, [words.data, query, activeTags, status, statusById, level, levels])
  const filtered = query.trim() !== '' || activeTags.length > 0 || status !== null || level !== null
  const levelCounts = useMemo(() => {
    const map = new Map<LevelFilter, number>()
    for (const w of words.data ?? []) {
      const l = levelOf(w.term, levels) ?? NO_LEVEL
      map.set(l, (map.get(l) ?? 0) + 1)
    }
    return map
  }, [words.data, levels])
  const statusCounts = useMemo(() => {
    const map = new Map<Status, number>()
    for (const st of statusById.values()) map.set(st, (map.get(st) ?? 0) + 1)
    return map
  }, [statusById])
  const tagCounts = useMemo(() => {
    const map = new Map<string, number>()
    for (const w of words.data ?? []) for (const id of w.tagIds) map.set(id, (map.get(id) ?? 0) + 1)
    return map
  }, [words.data])

  // Any new filter starts from the first page again.
  function filter(apply: () => void) {
    apply()
    setLimit(PAGE)
  }

  function startEdit(w: WordWithTags) {
    setEditing({
      id: w.id,
      term: w.term,
      translation: w.translation,
      definition: w.definition ?? '',
      example: w.example ?? '',
      ipa: w.ipa ?? '',
      pos: w.pos ?? '',
      ...('note' in w && { note: w.note ?? '' }),
      audio_url: w.audio_url ?? '',
      ...(w.article && { article: w.article }),
      ...(w.plural && { plural: w.plural }),
      tagNames: w.tagIds.map((id) => tagById.get(id)?.name).filter((n): n is string => Boolean(n)),
    })
  }

  function onSubmit(input: WordInput) {
    save.mutate(input, { onSuccess: () => setEditing(null) })
  }

  function onDelete(w: WordWithTags) {
    if (window.confirm(t('words.deleteConfirm', { term: w.term }))) remove.mutate(w.id)
  }

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-light tracking-tight sm:text-3xl">
          {t('words.title')} <span className="text-lg text-white/55">{words.data?.length ?? ''}</span>
        </h1>
        {/* On a phone «Додати» stays next to the title and the three import buttons share the next line. */}
        <button
          onClick={() => {
            save.reset()
            setEditing('new')
          }}
          className="btn-primary px-3 text-sm whitespace-nowrap sm:order-last sm:px-[1.1rem] sm:text-base"
        >
          {t('words.add')}
        </button>
        <div className="flex w-full gap-2 text-sm *:flex-1 sm:ml-auto sm:w-auto sm:text-base sm:*:flex-none">
          <button onClick={() => setImporting(true)} className="btn-ghost px-3 sm:px-[1.1rem]">
            {t('words.import')}
          </button>
          <button onClick={() => setFromText(true)} className="btn-ghost px-3 whitespace-nowrap sm:px-[1.1rem]">
            {t('words.fromText')}
          </button>
          <button onClick={() => setFromImage(true)} className="btn-ghost px-3 whitespace-nowrap sm:px-[1.1rem]">
            {t('words.fromImage')}
          </button>
        </div>
      </div>

      <input
        type="search"
        enterKeyHint="search"
        placeholder={t('words.search')}
        value={query}
        onChange={(e) => filter(() => setQuery(e.target.value))}
        className="field"
      />

      <div className="relative flex flex-wrap items-center gap-2">
        <SelectMenu
          label={t('words.statusFilter')}
          value={status}
          width="sm:w-64"
          options={FILTERS.map((value) => ({ value, label: t(`words.filter.${value ?? 'all'}` as MessageKey), count: value === null ? words.data?.length : (statusCounts.get(value) ?? 0) }))}
          onChange={(v) => filter(() => setStatus(v))}
        />
        {levels && (
          <SelectMenu<LevelFilter>
            label={t('words.levelFilter')}
            value={level}
            width="sm:w-56"
            options={[
              { value: null, label: t('words.filter.all'), count: words.data?.length },
              ...WORD_LEVELS.map((l) => ({ value: l, label: l, count: levelCounts.get(l) ?? 0 })),
              { value: NO_LEVEL, label: t('words.noLevel'), count: levelCounts.get(NO_LEVEL) ?? 0 },
            ]}
            onChange={(v) => filter(() => setLevel(v))}
          />
        )}
        {(tags.data?.length ?? 0) > 0 && <TagPicker tags={tags.data!} selected={activeTags} counts={tagCounts} onChange={(ids) => filter(() => setActiveTags(ids))} />}
        <Link to="/tags" className="rounded-xl px-2 py-2 text-sm text-accent hover:underline">
          {t('words.manageTags')}
        </Link>
        {words.data && filtered && (
          <span className="ml-auto text-sm text-white/60">
            {t('words.shown', { shown: visible.length, total: words.data.length })}
            <button
              onClick={() =>
                filter(() => {
                  setQuery('')
                  setActiveTags([])
                  setStatus(null)
                  setLevel(null)
                })
              }
              className="ml-2 text-accent hover:underline"
            >
              {t('words.reset')}
            </button>
          </span>
        )}
      </div>

      {words.data && !filtered && <FillDetailsCard words={words.data} />}
      {words.data && !filtered && <PronunciationCard words={words.data} />}

      {words.isLoading && <p className="animate-pulse text-white/50">{t('app.loading')}</p>}
      {words.error && <p className="text-bad">{(words.error as Error).message}</p>}
      {words.data && visible.length === 0 && (
        <div className="glass space-y-3 rounded-3xl p-8 text-center text-white/50">
          <p>{words.data.length === 0 ? t('words.empty') : t('words.nothingFound')}</p>
          {words.data.length === 0 && (
            <button onClick={() => setImporting(true)} className="btn-ghost">
              {t('words.importButton')}
            </button>
          )}
        </div>
      )}

      {visible.length > 0 && (
        <ul className="card-list">
          {visible.slice(0, limit).map((w) => {
            const wordStatus = statusById.get(w.id) ?? 'new'
            const st = { ...STATUS[wordStatus], label: statusLabel(wordStatus) }
            const expanded = open === w.id
            return (
              <li key={w.id} className={expanded ? 'bg-white/4' : ''}>
                <div className="flex items-center gap-1 py-1 pr-1.5 pl-3">
                  <button
                    onClick={() => setOpen(expanded ? null : w.id)}
                    aria-expanded={expanded}
                    className="flex min-w-0 flex-1 flex-col py-1.5 text-left sm:flex-row sm:items-baseline sm:gap-3"
                  >
                    <span className="max-w-full truncate font-medium sm:max-w-[45%] sm:shrink-0">
                      {hasArticles && w.article && <span className="font-light text-white/55">{w.article} </span>}
                      {w.term}
                    </span>
                    <span className="min-w-0 truncate text-sm font-light text-white/55 sm:text-base">{w.translation}</span>
                  </button>
                  {levelOf(w.term, levels) && (
                    <span title={t('words.levelTitle')} className="w-6 shrink-0 text-center text-[0.625rem] text-white/55 tabular-nums">
                      {levelOf(w.term, levels)}
                    </span>
                  )}
                  <span title={st.label} className={`size-2 shrink-0 rounded-full ${st.dot}`} aria-label={st.label} />
                  <SpeakButton text={w.term} className="size-8 shrink-0 pointer-coarse:size-10" />
                </div>
                {expanded && (
                  <div className="space-y-2 px-3 pb-3 text-sm">
                    {(w.ipa || w.pos || pluralOf(w)) && (
                      <p className="flex flex-wrap gap-x-2 text-white/60">
                        {w.ipa && <span className="font-mono text-white/65">{w.ipa}</span>}
                        {w.pos && <span>{posLabel(w.pos)}</span>}
                        {pluralOf(w) && <span>{t('words.plural', { form: pluralOf(w)! })}</span>}
                      </p>
                    )}
                    {w.definition && <p className="text-white/55">{w.definition}</p>}
                    {w.example && <p className="text-white/60 italic">{w.example}</p>}
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className={`text-xs ${st.text}`}>{st.label}</span>
                      {w.tagIds.map((id) => {
                        const tag = tagById.get(id)
                        return (
                          <button
                            key={id}
                            onClick={() => filter(() => setActiveTags([id]))}
                            className="inline-flex items-center gap-1 rounded-full bg-white/8 px-2 py-0.5 text-xs text-white/60 hover:bg-white/12"
                          >
                            {tag?.color && <span className="size-1.5 rounded-full" style={{ background: tag.color }} aria-hidden />}
                            {tag && tagLabel(tag.name)}
                          </button>
                        )
                      })}
                      <span className="ml-auto flex gap-1">
                        <button onClick={() => startEdit(w)} className="rounded-lg px-2.5 py-1 text-white/60 hover:bg-white/8 hover:text-white">
                          {t('words.edit')}
                        </button>
                        <button onClick={() => onDelete(w)} className="rounded-lg px-2.5 py-1 text-white/60 hover:bg-bad/10 hover:text-bad">
                          {t('words.delete')}
                        </button>
                      </span>
                    </div>
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      )}

      {visible.length > limit && (
        <button onClick={() => setLimit((n) => n + PAGE * 2)} className="btn-ghost w-full">
          {t('words.showMore', { n: visible.length - limit })}
        </button>
      )}

      {importing && <ImportDialog onClose={() => setImporting(false)} />}
      {fromText && <AddFromTextDialog words={words.data ?? []} onClose={() => setFromText(false)} />}
      {fromImage && <AddFromImageDialog words={words.data ?? []} onClose={() => setFromImage(false)} />}

      {editing && (
        <WordForm
          initial={editing === 'new' ? undefined : editing}
          suggestions={(tags.data ?? []).map((t) => t.name)}
          saving={save.isPending}
          error={save.error ? (save.error as Error).message : null}
          onSubmit={onSubmit}
          onCancel={() => setEditing(null)}
        />
      )}
    </section>
  )
}
