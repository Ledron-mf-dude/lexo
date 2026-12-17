import QuizSettings from '../components/QuizSettings'
import CloudAccount from '../components/CloudAccount'
import DataSafety from '../components/DataSafety'
import { useTags, useWords } from '../lib/queries'
import { canSpeak, setAutoSpeak, speak, useAutoSpeak, useVoiceMissing } from '../lib/speech'
import { useTitle } from '../lib/useTitle'
import { setAccent, useAccent } from '../lib/accent'
import NoVoiceNote from '../components/NoVoiceNote'
import { availableLangs, hasGrammar, langConfig, studyLang, switchLang } from '../lib/lang'
import { setTheme, themePref } from '../lib/theme'
import { hasCatalog, t } from '../i18n'
import { NATIVE_NAMES, NATIVES, nativeLang, switchNative } from '../lib/native'

/** A sentence to try the voice of a language without the British / American choice. */
const SAMPLE: Partial<Record<string, string>> = {
  de: 'Hallo! So klingen die Wörter. Der Tisch, die Straße, das Mädchen.',
  es: '¡Hola! Así suenan las palabras. La canción, el niño, el año.',
}

export default function Account() {
  useTitle(t('account.title'))
  const words = useWords()
  const tags = useTags()
  const autoSpeak = useAutoSpeak()
  const accent = useAccent()
  const theme = themePref.use()
  const noVoice = useVoiceMissing()

  return (
    <section className="page-text space-y-5">
      <h1 className="text-2xl font-light tracking-tight sm:text-3xl">{t('account.title')}</h1>

      <CloudAccount />

      <DataSafety words={words.data} tags={tags.data} />

      {/* The interface language, each written in itself: a reader who cannot read the current one still finds theirs. */}
      <div className="glass flex flex-wrap items-center justify-between gap-3 rounded-3xl p-6">
        <span>
          <span className="block text-lg font-light">
            <span aria-hidden>🌐 </span>
            {t('account.native')}
          </span>
          <span className="block text-xs text-white/55">{t('account.nativeHint')}</span>
          {!hasCatalog(nativeLang()) && <span className="mt-1 block text-xs text-warn">{t('account.nativeFallback')}</span>}
        </span>
        <div className="segmented">
          {NATIVES.map((l) => (
            <button key={l} lang={l} onClick={() => l !== nativeLang() && switchNative(l)} data-on={l === nativeLang()}>
              {NATIVE_NAMES[l]}
            </button>
          ))}
        </div>
      </div>

      {/* Only languages with content are offered; while English is the only one, there is nothing to choose. */}
      {availableLangs.length > 1 && (
        <div className="glass flex flex-wrap items-center justify-between gap-3 rounded-3xl p-6">
          <span>
            <span className="block text-lg font-light">{t('account.studyLang')}</span>
            <span className="block text-xs text-white/55">{t('account.studyLangHint')}</span>
          </span>
          <div className="segmented">
            {availableLangs.map((l) => (
              <button key={l} onClick={() => l !== studyLang && switchLang(l, '/account')} data-on={l === studyLang}>
                {t('lang.name', { lang: l })}
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="glass flex flex-wrap items-center justify-between gap-3 rounded-3xl p-6">
        <span>
          <span className="block text-lg font-light">{t('account.look')}</span>
          <span className="block text-xs text-white/55">{t('account.lookHint')}</span>
        </span>
        <div className="segmented">
          <button onClick={() => setTheme('dark')} data-on={theme === 'dark'}>
            {t('account.themeDark')}
          </button>
          <button onClick={() => setTheme('light')} data-on={theme === 'light'}>
            {t('account.themeLight')}
          </button>
          <button onClick={() => setTheme('system')} data-on={theme === 'system'}>
            {t('account.themeSystem')}
          </button>
        </div>
      </div>

      {canSpeak && (
        <div className="glass space-y-3 rounded-3xl p-6">
          <h2 className="text-lg font-light">{t('account.speech')}</h2>
          <label className="flex cursor-pointer items-center justify-between gap-4">
            <span className="text-sm text-white/70">
              {t('account.autoSpeak')}
              <span className="block text-xs text-white/55">{t('account.autoSpeakHint')}</span>
            </span>
            <input type="checkbox" checked={autoSpeak} onChange={(e) => setAutoSpeak(e.target.checked)} className="size-5 shrink-0 accent-accent" />
          </label>
          {langConfig.features.accent && (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <span className="text-sm text-white/70">
                  {t('account.accent')}
                  <span className="block text-xs text-white/55">{t('account.accentHint')}</span>
                </span>
                <div className="segmented">
                  <button onClick={() => setAccent('GB')} data-on={accent === 'GB'}>
                    {t('account.accentGB')}
                  </button>
                  <button onClick={() => setAccent('US')} data-on={accent === 'US'}>
                    {t('account.accentUS')}
                  </button>
                </div>
              </div>
              <button onClick={() => speak(accent === 'US' ? 'Hello! This is how words will sound. Color, center, schedule.' : 'Hello! This is how words will sound. Colour, centre, schedule.')} className="btn-ghost text-sm">
                {t('account.testVoice')}
              </button>
            </>
          )}
          {!langConfig.features.accent && !noVoice && SAMPLE[studyLang] && (
            <button onClick={() => speak(SAMPLE[studyLang]!)} className="btn-ghost text-sm">
              {t('account.testVoice')}
            </button>
          )}
        </div>
      )}
      {canSpeak && <NoVoiceNote />}

      {hasGrammar && (
      <div className="glass space-y-3 rounded-3xl p-6">
        <h2 className="text-lg font-light">{t('account.quiz')}</h2>
        <p className="text-sm text-white/50">{t('account.quizHint')}</p>
        <QuizSettings deckSize />
      </div>
      )}
    </section>
  )
}
