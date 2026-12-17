import { t } from '../i18n'
import { autoNextPref, deckSizePref } from '../lib/prefs'

/** Per-device quiz settings, under the result: round length (one topic only) and auto-advance after a right answer. */
export default function QuizSettings({ deckSize }: { deckSize: boolean }) {
  const size = deckSizePref.use()
  const auto = autoNextPref.use()
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-white/50">
      {deckSize && (
        <div className="flex items-center gap-2">
          <span>{t('quizSettings.deckSize')}</span>
          <div className="segmented" role="group" aria-label={t('quizSettings.deckSize')}>
            {(['10', '20', 'all'] as const).map((v) => (
              <button key={v} onClick={() => deckSizePref.set(v)} data-on={size === v}>
                {v === 'all' ? t('quizSettings.wholeTopic') : v}
              </button>
            ))}
          </div>
        </div>
      )}
      <label className="flex cursor-pointer items-center gap-2">
        <input type="checkbox" checked={auto === 'on'} onChange={(e) => autoNextPref.set(e.target.checked ? 'on' : 'off')} className="size-4 accent-accent" />
        {t('quizSettings.autoNext')}
      </label>
    </div>
  )
}
