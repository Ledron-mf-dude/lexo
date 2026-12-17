import { t } from '../../i18n'
import { useRef, useState, type FormEvent } from 'react'
import { langConfig, studyLang } from '../../lib/lang'
import type { Checked } from '../../lib/langRules'
import type { Grade } from '../../lib/sm2'
import type { Card } from '../../lib/session'
import { articleLabel, checkTerm, hasArticles, notesText, termLabel } from '../../lib/study'
import CharBar from '../CharBar'
import Verdict from './Verdict'

interface Props {
  card: Card
  onGrade: (grade: Grade) => void
}

/**
 * Show the translation, the user types the word. Small typos are accepted with a lower grade. A German or Spanish
 * noun is typed with its article (`der Tisch`): the gender is learnt with the word.
 */
export default function Typing({ card, onGrade }: Props) {
  const { word } = card
  const [value, setValue] = useState('')
  const [checked, setChecked] = useState<Checked | null>(null)
  const input = useRef<HTMLInputElement>(null)
  const withArticle = hasArticles && Boolean(word.article)

  function submit(e: FormEvent) {
    e.preventDefault()
    if (checked === null && value.trim() !== '') setChecked(checkTerm(value, word))
  }

  return (
    <div className="space-y-4">
      <div className="glass grid min-h-56 place-items-center rounded-[2rem] p-8 text-center">
        <div className="space-y-3">
          <p className="text-xs tracking-widest text-white/55 uppercase">{t('ex.typing.prompt')}</p>
          <p className="text-3xl font-light tracking-tight break-words">{word.translation}</p>
          {word.definition && <p className="text-sm text-white/55">{word.definition}</p>}
          <p className="text-xs text-white/50">
            {t('ex.typing.hint', { n: word.term.length, first: word.term[0] })}
            {withArticle && <span className="block">{t('ex.typing.withArticle', { articles: langConfig.articles!.join(' / ') })}</span>}
          </p>
        </div>
      </div>

      {checked === null ? (
        <form onSubmit={submit} className="space-y-2">
          <CharBar target={input} className="sm:justify-center" />
          <input
            ref={input}
            autoFocus
            lang={studyLang}
            autoComplete="off"
            autoCapitalize="off"
            spellCheck={false}
            value={value}
            onChange={(e) => setValue(e.target.value)}
            placeholder={t('ex.typing.placeholder')}
            className="field text-center text-lg"
          />
          <div className="grid grid-cols-2 gap-2">
            <button type="button" onClick={() => setChecked({ result: 'wrong', notes: [] })} className="btn-ghost">
              {t('ex.dontKnow')}
            </button>
            <button disabled={value.trim() === ''} className="btn-primary">
              {t('ex.check')}
            </button>
          </div>
        </form>
      ) : (
        <Verdict result={checked.result} expected={termLabel(word)} label={articleLabel(checked)} notes={notesText(checked.notes)} word={word} onGrade={onGrade} />
      )}
    </div>
  )
}
