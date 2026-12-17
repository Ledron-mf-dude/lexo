import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { pairTitle, type useGrammarReview } from '../lib/grammarReview'
import { lp } from '../lib/lang'
import { t } from '../i18n'
import { tr } from '../i18n/react'

const SHOWN_PAIRS = 3

export type Pairs = ReturnType<typeof useGrammarReview>['pairs']

/** Topic pairs that are easy to confuse; pairs where both topics have current mistakes come first, framed in red. */
export function ContrastPairs({ pairs }: { pairs: Pairs }) {
  const navigate = useNavigate()
  const [all, setAll] = useState(false)
  const shown = all ? pairs : pairs.slice(0, SHOWN_PAIRS)
  return (
    <div className="glass space-y-2 rounded-2xl p-4">
      <p className="text-sm text-white/60">
        {tr('review.pairs', { span: (s) => <span className="text-white/55">{s}</span> })}
      </p>
      <div className="flex flex-wrap gap-1.5">
        {shown.map(({ pair, both }) => (
          <button
            key={pair.join()}
            onClick={() => navigate(lp(`/grammar/practice?pair=${pair.join(',')}`))}
            className={`chip ${both ? 'border-bad/40! text-white' : ''}`}
            title={both ? t('review.bothMistakes') : undefined}
          >
            {pairTitle(pair)}
          </button>
        ))}
        {pairs.length > SHOWN_PAIRS && (
          <button onClick={() => setAll((a) => !a)} className="px-2 text-sm text-accent hover:underline">
            {all ? t('review.less') : t('review.all', { n: pairs.length })}
          </button>
        )}
      </div>
    </div>
  )
}
