import { t } from '../../i18n'
import { useEffect } from 'react'
import { useSpeakOnShow } from '../../lib/speech'
import type { Grade } from '../../lib/sm2'
import { pluralOf, termLabel } from '../../lib/study'
import SpeakButton from '../SpeakButton'
import type { TypedResult } from '../../lib/text'
import type { Word } from '../../types'

interface Props {
  result: TypedResult
  expected: string
  onGrade: (grade: Grade) => void
  /** Heading for a near miss; typing says «одруківка», speaking says the sound was a little off. */
  typoLabel?: string
  /** Heading instead of the default one (a noun typed without its article, another gender). */
  label?: string
  /** Remarks under the answer: why a right answer got a note, what a near miss lacked. */
  notes?: string[]
  /** The word behind the answer: after a miss its transcription, example and note help it stick. */
  word?: Pick<Word, 'ipa' | 'example' | 'note' | 'term' | 'article' | 'plural'>
}

const GRADE: Record<TypedResult, Grade> = { exact: 'good', note: 'good', typo: 'hard', wrong: 'again' }

/**
 * Feedback after a typed / assembled answer. A perfect answer moves on by itself;
 * a remark, a typo or a miss waits for the user so the correct spelling can be read.
 */
export default function Verdict({ result, expected, onGrade, typoLabel, label, notes = [], word }: Props) {
  useSpeakOnShow(expected)
  useEffect(() => {
    if (result === 'exact') {
      const timer = setTimeout(() => onGrade('good'), 800)
      return () => clearTimeout(timer)
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault()
        onGrade(GRADE[result])
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [result, onGrade])

  if (result === 'exact') return <p className="text-center text-good">{t('verdict.right')}</p>

  // A noun's article and plural are shown with it, whatever the exercise asked for.
  const noun = word ? termLabel(word) : expected
  const plural = word ? pluralOf(word) : null
  const tone = result === 'note' ? 'good' : result === 'typo' ? 'accent' : 'bad'
  const heading = label ?? (result === 'note' ? t('verdict.note') : result === 'typo' ? (typoLabel ?? t('verdict.typo')) : t('verdict.wrong'))

  return (
    <div className="space-y-3">
      <div className={`glass rounded-2xl p-4 text-center ${tone === 'good' ? 'border-good/50!' : tone === 'accent' ? 'border-accent/50!' : 'border-bad/50!'}`}>
        <p className={`text-sm ${tone === 'good' ? 'text-good' : tone === 'accent' ? 'text-accent' : 'text-bad'}`}>{heading}</p>
        <p className="mt-1 flex items-center justify-center gap-2 text-2xl break-words">
          {expected}
          <SpeakButton text={expected} />
        </p>
        {(noun !== expected || plural) && (
          <p className="text-sm text-white/60">
            {noun !== expected && noun}
            {noun !== expected && plural && ' · '}
            {plural && t('ex.plural', { plural })}
          </p>
        )}
        {notes.map((n) => (
          <p key={n} className="mt-1 text-sm text-white/65">
            {n}
          </p>
        ))}
        {word?.ipa && <p className="text-sm text-white/55">{word.ipa}</p>}
        {word?.example && (
          <p className="mt-2 flex items-start justify-center gap-1 text-sm text-white/70 italic">
            <span>{word.example}</span>
            <SpeakButton text={word.example} />
          </p>
        )}
        {word?.note && <p className="mt-2 text-sm text-white/60">💡 {word.note}</p>}
      </div>
      <button onClick={() => onGrade(GRADE[result])} className="btn-primary w-full">
        {t('ex.next')}
      </button>
    </div>
  )
}
