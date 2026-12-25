import { useMemo, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import DailyGoal from '../components/DailyGoal'
import Session from '../components/practice/Session'
import TagPicker from '../components/TagPicker'
import WordOfDay from '../components/WordOfDay'
import { useProgress, useTags, useWords, type WordWithTags } from '../lib/queries'
import { canRecognize } from '../lib/recognition'
import { canSpeak, useVoiceMissing } from '../lib/speech'
import NoVoiceNote from '../components/NoVoiceNote'
import { EXERCISES as ALL_EXERCISES, countSources, pickWords, type Exercise, type SessionConfig, type Source } from '../lib/session'
import type { Progress } from '../types'
import { useTitle } from '../lib/useTitle'
import { t, type MessageKey } from '../i18n'
import { tr } from '../i18n/react'
import { matchesLevel, useWordLevels, WORD_LEVELS, type LevelFilter } from '../lib/wordLevels'
import { practiceSettingsPref } from '../lib/prefs'
import { hasGrammar, hasReading, lp } from '../lib/lang'

// Listening needs speech synthesis and speaking needs speech recognition; browsers without them do not show those exercises.
const SPOKEN_EXERCISES = ALL_EXERCISES.filter((e) => ((e.value !== 'listen' && e.value !== 'dictation') || canSpeak) && (e.value !== 'speak' || canRecognize))

// Ready-made complexes: every word goes through all of the listed exercises in one session.
const PRESETS: { titleKey: MessageKey; modes: Exercise[] }[] = [
  { titleKey: 'practice.preset.quick', modes: ['choice', 'typing'] },
  { titleKey: 'practice.preset.full', modes: ['choice', 'translation', 'scramble', 'typing'] },
  { titleKey: 'practice.preset.mixed', modes: ['match', 'cloze', 'listen', 'typing'] },
]

// Recognising a word comes before producing it; the grid shows the two kinds apart.
const EXERCISE_GROUPS: { titleKey: MessageKey; modes: Exercise[] }[] = [
  { titleKey: 'practice.group.recognise', modes: ['choice', 'match', 'matchdef', 'flashcard', 'gender', 'cloze', 'passage'] },
  { titleKey: 'practice.group.recall', modes: ['translation', 'gaps', 'scramble', 'listen', 'dictation', 'typing', 'speak'] },
]

const MODES_KEY = 'lexo.practice.modes'

/** The exercises picked last time, in the order picked (per browser); empty means automatic. */
function loadModes(): Exercise[] {
  try {
    const saved = JSON.parse(localStorage.getItem(MODES_KEY) ?? '[]') as string[]
    return saved.filter((m): m is Exercise => SPOKEN_EXERCISES.some((e) => e.value === m))
  } catch {
    return []
  }
}

function saveModes(modes: Exercise[]) {
  try {
    localStorage.setItem(MODES_KEY, JSON.stringify(modes))
  } catch {
    // private mode etc.: the choice just is not remembered
  }
}

const limits = [10, 20, 50, 100]

/** Router state: from the grammar section (exactly these words) or from the statistics page (a preset source). */
interface NavState {
  wordIds?: string[]
  title?: string
  source?: Source
}

export default function Practice() {
  useTitle(t('nav.practice'))
  const nav = (useLocation().state as NavState | null) ?? null
  // Without a voice for German or Spanish, listening exercises would be silent: they are not offered.
  const noVoice = useVoiceMissing()
  const EXERCISES = noVoice ? SPOKEN_EXERCISES.filter((e) => e.value !== 'listen' && e.value !== 'dictation') : SPOKEN_EXERCISES
  const fromArticle = nav?.wordIds && nav.title ? { wordIds: nav.wordIds, title: nav.title } : null
  const words = useWords()
  const tags = useTags()
  const progress = useProgress()

  const [config, setConfig] = useState<SessionConfig>(() =>
    fromArticle
      ? { source: 'subset', subset: { ids: fromArticle.wordIds, title: fromArticle.title }, tagIds: [], limit: limits.find((n) => n >= fromArticle.wordIds.length) ?? 100, modes: loadModes() }
      : { source: nav?.source ?? 'today', tagIds: [], limit: 20, modes: loadModes() },
  )
  const [running, setRunning] = useState<WordWithTags[] | null>(null)
  const settingsOpen = practiceSettingsPref.use() === 'open'
  // Level filter (per session, not remembered): words of the chosen CEFR levels only; empty = all words.
  const [levelFilter, setLevelFilter] = useState<LevelFilter[]>([])
  const levels = useWordLevels()
  // Words from a grammar article are practised as they are; the level filter applies to the other sources.
  const pool = useMemo(
    () => (config.source === 'subset' || levelFilter.length === 0 ? (words.data ?? []) : (words.data ?? []).filter((w) => matchesLevel(w.term, levels, levelFilter))),
    [words.data, levels, levelFilter, config.source],
  )

  const progressById = useMemo(() => new Map((progress.data ?? []).map((p): [string, Progress] => [p.word_id, p])), [progress.data])
  const tagCounts = useMemo(() => {
    const map = new Map<string, number>()
    for (const w of words.data ?? []) for (const id of w.tagIds) map.set(id, (map.get(id) ?? 0) + 1)
    return map
  }, [words.data])
  const counts = useMemo(
    () => countSources(pool, progressById, config.tagIds),
    [pool, progressById, config.tagIds],
  )

  const sources: { value: Source; title: string; hint: string; count: number }[] = [
    ...(config.subset
      ? [{ value: 'subset' as Source, title: t('practice.source.subset', { title: config.subset.title }), hint: t('practice.source.subsetHint'), count: config.subset.ids.length }]
      : []),
    {
      value: 'today',
      title: t('practice.source.today'),
      hint:
        counts.later > 0
          ? t('practice.source.todayHintLater', { due: counts.due, fresh: counts.fresh, later: counts.later })
          : t('practice.source.todayHint', { due: counts.due, fresh: counts.fresh }),
      count: counts.due + counts.fresh,
    },
    { value: 'new', title: t('practice.source.new'), hint: t('practice.source.newHint'), count: counts.fresh },
    { value: 'hard', title: t('practice.source.hard'), hint: t('practice.source.hardHint'), count: counts.hard },
    { value: 'all', title: t('practice.source.all'), hint: t('practice.source.allHint'), count: counts.all },
  ]
  const available = sources.find((s) => s.value === config.source)?.count ?? 0

  if (words.isLoading || progress.isLoading) return <p className="text-white/50">{t('practice.loading')}</p>
  const error = (words.error ?? progress.error) as Error | null
  if (error) return <p className="text-bad">{error.message}</p>

  if (running) {
    return (
      // A session stays a centred column on a wide screen.
      <div className="page-narrow">
        <Session
          words={running}
          allWords={words.data ?? []}
          progress={progressById}
          modes={config.modes}
          onFinish={() => setRunning(null)}
        />
      </div>
    )
  }

  // The order of `modes` is the order of the rounds: exercises run in the order they were picked.
  function setModes(modes: Exercise[]) {
    saveModes(modes)
    setConfig((c) => ({ ...c, modes }))
  }

  function toggleExercise(value: Exercise) {
    setModes(config.modes.includes(value) ? config.modes.filter((m) => m !== value) : [...config.modes, value])
  }

  function start() {
    const picked = pickWords(pool, progressById, config)
    if (picked.length > 0) setRunning(picked)
  }

  // No word of this language yet (a new device, or a language just chosen): say what to do instead of four empty tiles.
  if (words.data && words.data.length === 0) {
    return (
      <section className="mx-auto max-w-6xl space-y-6">
        <h1 className="text-2xl font-light tracking-tight sm:text-3xl">{t('nav.practice')}</h1>
        <div className="glass space-y-4 rounded-3xl p-6 sm:p-8 lg:mx-auto lg:max-w-xl">
          <h2 className="text-xl font-light">{t('practice.first.title')}</h2>
          <p className="text-white/60">{t('practice.first.text')}</p>
          <div className="flex flex-wrap gap-2">
            <Link to="/words" className="btn-primary">
              {t('practice.first.add')}
            </Link>
            {hasGrammar && (
              <Link to={lp('/grammar')} className="btn-ghost">
                {t('nav.grammar')}
              </Link>
            )}
            {hasReading && (
              <Link to={lp('/reading')} className="btn-ghost">
                {t('nav.reading')}
              </Link>
            )}
          </div>
        </div>
      </section>
    )
  }

  const wordCount = Math.min(available, config.limit)
  const complex = config.modes.length >= 2
  const quoted = (m: Exercise) => t('practice.quoted', { name: SPOKEN_EXERCISES.find((e) => e.value === m)!.label })
  const modeHint =
    config.modes.length === 0
      ? ''
      : complex
        ? t('practice.modeHintComplex', { modes: config.modes.map(quoted).join(' → '), cards: wordCount * config.modes.length })
        : t('practice.modeHintSingle')

  const label = 'text-xs tracking-widest text-white/55 uppercase'

  // What the session will be, in one line, so the settings can stay folded away.
  const modesSummary =
    config.modes.length === 0 ? t('practice.summary.auto') : complex ? t('practice.summary.complex', { n: config.modes.length }) : quoted(config.modes[0])
  const summary = [
    t('practice.summary.words', { n: wordCount }),
    modesSummary,
    levelFilter.length > 0 && config.source !== 'subset' ? t('practice.summary.level', { levels: levelFilter.join(', ') }) : null,
    config.tagIds.length > 0 ? t('practice.summary.tags', { n: config.tagIds.length }) : null,
  ]
    .filter(Boolean)
    .join(' · ')

  return (
    <section className="mx-auto max-w-6xl space-y-6">
      <h1 className="text-2xl font-light tracking-tight sm:text-3xl">{t('nav.practice')}</h1>

      <DailyGoal />
      <NoVoiceNote />

      <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
        {sources.map((s) => (
          <button
            key={s.value}
            onClick={() => setConfig((c) => ({ ...c, source: s.value }))}
            aria-pressed={config.source === s.value}
            className={`glass min-w-0 rounded-2xl p-3 text-left transition-colors sm:p-4 ${s.value === 'subset' ? 'col-span-2 lg:col-span-4' : ''} ${config.source === s.value ? 'border-accent! bg-accent/10' : 'hover:bg-white/10'}`}
          >
            <div className="flex items-baseline justify-between gap-2">
              <span className="min-w-0 text-sm leading-tight font-medium break-words sm:text-base">{s.title}</span>
              <span className="text-lg font-light text-accent tabular-nums sm:text-xl">{s.count}</span>
            </div>
            <p className="text-xs text-white/55 sm:text-sm">{s.hint}</p>
          </button>
        ))}
      </div>

      {/* Start comes right after the source: most sessions keep the settings as they are. */}
      <div className="space-y-2 lg:mx-auto lg:max-w-xl">
        <button onClick={start} disabled={available === 0} className="btn-primary w-full py-3 text-lg">
          {available === 0
            ? t('practice.noWords')
            : complex
              ? t('practice.startComplex', { n: wordCount, m: config.modes.length })
              : t('practice.start', { n: wordCount })}
        </button>
        <button
          onClick={() => practiceSettingsPref.set(settingsOpen ? 'closed' : 'open')}
          aria-expanded={settingsOpen}
          className="flex w-full items-center justify-between gap-3 rounded-2xl px-1 py-1 text-left text-sm text-white/50 hover:text-white"
        >
          <span className="min-w-0">{tr('practice.settings', { summary, s: (text) => <span className="text-white/55">{text}</span> })}</span>
          <span aria-hidden="true">{settingsOpen ? '▴' : '▾'}</span>
        </button>
      </div>

      {settingsOpen && (
        <div className="space-y-6">
          <div className="relative flex flex-wrap items-end gap-x-6 gap-y-4">
            <div className="space-y-2">
              <p className={label}>{t('practice.limit')}</p>
              <div className="segmented">
                {limits.map((n) => (
                  <button key={n} onClick={() => setConfig((c) => ({ ...c, limit: n }))} data-on={config.limit === n} className="min-w-11">
                    {n}
                  </button>
                ))}
              </div>
            </div>
            {levels && config.source !== 'subset' && (
              <div className="space-y-2">
                <p className={label}>
                  {t('practice.level')} <span className="tracking-normal normal-case">{levelFilter.length === 0 ? t('practice.levelAll') : ''}</span>
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {WORD_LEVELS.map((l) => (
                    <button
                      key={l}
                      onClick={() => setLevelFilter((f) => (f.includes(l) ? f.filter((x) => x !== l) : [...f, l]))}
                      data-on={levelFilter.includes(l)}
                      aria-pressed={levelFilter.includes(l)}
                      className="chip min-w-10 justify-center"
                    >
                      {l}
                    </button>
                  ))}
                </div>
              </div>
            )}
            {(tags.data?.length ?? 0) > 0 && (
              <div className="min-w-0 space-y-2">
                <p className={label}>
                  {t('practice.tags')} <span className="tracking-normal normal-case">{config.tagIds.length === 0 ? t('practice.tagsAll') : ''}</span>
                </p>
                <TagPicker tags={tags.data!} selected={config.tagIds} counts={tagCounts} onChange={(ids) => setConfig((c) => ({ ...c, tagIds: ids }))} />
              </div>
            )}
          </div>

          <div className="space-y-3">
            <div className="flex items-baseline justify-between gap-3">
              <p className={label}>{t('practice.exercises')}</p>
              {config.modes.length > 0 && (
                <button onClick={() => setModes([])} className="text-xs text-white/60 hover:text-white">
                  {t('practice.reset')}
                </button>
              )}
            </div>
            <button onClick={() => setModes([])} data-on={config.modes.length === 0} className="tile w-full">
              <span className="font-medium">{t('practice.auto')}</span>
              <span className="text-xs text-white/60">{t('practice.autoHint')}</span>
            </button>
            {EXERCISE_GROUPS.map((group) => (
              <div key={group.titleKey} className="space-y-1.5">
                <p className="text-xs text-white/55">{t(group.titleKey)}</p>
                <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3 lg:grid-cols-4">
                  {EXERCISES.filter((e) => group.modes.includes(e.value)).map((e) => {
                    const on = config.modes.includes(e.value)
                    return (
                      <button key={e.value} onClick={() => toggleExercise(e.value)} aria-pressed={on} data-on={on} className="tile">
                        <span className={`grid size-5 shrink-0 place-items-center rounded-full text-[0.6875rem] tabular-nums ${on ? 'bg-accent text-on-accent' : 'border border-white/20'}`}>
                          {on ? (complex ? config.modes.indexOf(e.value) + 1 : '✓') : ''}
                        </span>
                        <span className="min-w-0">{e.label}</span>
                      </button>
                    )
                  })}
                </div>
              </div>
            ))}
            <div className="space-y-1.5">
              <p className="text-xs text-white/55">{t('practice.presets')}</p>
              <div className="grid gap-1.5 sm:grid-cols-3">
                {PRESETS.map((preset) => {
                  const on = preset.modes.join() === config.modes.join()
                  return (
                    <button key={preset.titleKey} onClick={() => setModes(preset.modes)} data-on={on} className="tile flex-col items-start! gap-0.5!">
                      <span className="font-medium">{t(preset.titleKey)}</span>
                      <span className="text-xs text-white/60">{preset.modes.map((m) => EXERCISES.find((e) => e.value === m)?.label).filter(Boolean).join(' → ')}</span>
                    </button>
                  )
                })}
              </div>
            </div>
            {config.modes.length > 0 && <p className="text-sm text-white/55">{modeHint}</p>}
            {config.modes.some((m) => ['cloze', 'passage', 'dictation', 'matchdef'].includes(m)) && (
              <p className="text-xs text-white/50">
                {t('practice.needsExample')}
              </p>
            )}
          </div>
        </div>
      )}

      <WordOfDay words={words.data ?? []} />
    </section>
  )
}
