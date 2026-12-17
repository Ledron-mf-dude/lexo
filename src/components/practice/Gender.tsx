import { t } from '../../i18n'
import { useEffect, useState } from 'react'
import { langConfig } from '../../lib/lang'
import type { Grade } from '../../lib/sm2'
import type { Card } from '../../lib/session'
import { useSpeakOnShow } from '../../lib/speech'
import { pluralOf, termLabel } from '../../lib/study'
import SpeakButton from '../SpeakButton'

const articles = langConfig.articles ?? []

interface Props {
  card: Card
  /** `given`: the wrong article picked. */
  onGrade: (grade: Grade, given?: string) => void
}

/** «der / die / das?» (Spanish «el / la?»): the noun without its article, the learner picks the gender. */
export default function Gender({ card, onGrade }: Props) {
  const { word } = card
  const right = word.article ?? ''
  const [picked, setPicked] = useState<string | null>(null)
  const answered = picked !== null
  const isRight = picked === right
  const plural = pluralOf(word)
  useSpeakOnShow(word.term)

  useEffect(() => {
    if (!answered || !isRight) return
    const timer = setTimeout(() => onGrade('good'), 900)
    return () => clearTimeout(timer)
  }, [answered, isRight, onGrade])

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (!answered) {
        const i = Number(e.key) - 1
        if (i >= 0 && i < articles.length) setPicked(articles[i])
      } else if (!isRight && (e.key === 'Enter' || e.key === ' ')) {
        e.preventDefault()
        onGrade('again', picked ?? undefined)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [answered, isRight, onGrade, picked])

  function style(a: string) {
    if (!answered) return 'hover:bg-white/15'
    if (a === right) return 'border-good/60 bg-good/15 text-good'
    if (a === picked) return 'border-bad/60 bg-bad/15 text-bad'
    return 'opacity-40'
  }

  return (
    <div className="space-y-4">
      <div className="glass grid min-h-56 place-items-center rounded-[2rem] p-8 text-center">
        <div className="space-y-3">
          <p className="text-xs tracking-widest text-white/55 uppercase">{t('ex.gender.prompt')}</p>
          <p className="flex items-center justify-center gap-2 text-4xl font-light tracking-tight break-words">
            {answered ? termLabel(word) : `… ${word.term}`}
            <SpeakButton text={word.term} />
          </p>
          <p className="text-sm text-white/55">{word.translation}</p>
          {answered && plural && <p className="text-sm text-white/55">{t('ex.plural', { plural })}</p>}
          {answered && word.example && <p className="text-sm text-white/55 italic">{word.example}</p>}
        </div>
      </div>

      <div className={`grid gap-2 ${articles.length === 3 ? 'grid-cols-3' : 'grid-cols-2'}`}>
        {articles.map((a, i) => (
          <button key={a} onClick={() => !answered && setPicked(a)} className={`glass rounded-2xl px-4 py-4 text-xl transition-colors ${style(a)}`}>
            <span className="mr-2 hidden text-xs text-white/50 md:inline">{i + 1}</span>
            {a}
          </button>
        ))}
      </div>

      {answered && !isRight && (
        <button onClick={() => onGrade('again', picked ?? undefined)} className="btn-primary w-full">
          {t('ex.next')}
        </button>
      )}
    </div>
  )
}
