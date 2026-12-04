import QuizSettings from '../components/QuizSettings'
import CloudAccount from '../components/CloudAccount'
import DataSafety from '../components/DataSafety'
import { useTags, useWords } from '../lib/queries'
import { canSpeak, setAutoSpeak, speak, useAutoSpeak, useVoiceMissing } from '../lib/speech'
import { useTitle } from '../lib/useTitle'
import { setAccent, useAccent } from '../lib/accent'
import NoVoiceNote from '../components/NoVoiceNote'
import { availableLangs, hasGrammar, langConfig, LANGS, studyLang, switchLang } from '../lib/lang'
import { setTheme, themePref } from '../lib/theme'

/** A sentence to try the voice of a language without the British / American choice. */
const SAMPLE: Partial<Record<string, string>> = {
  de: 'Hallo! So klingen die Wörter. Der Tisch, die Straße, das Mädchen.',
  es: '¡Hola! Así suenan las palabras. La canción, el niño, el año.',
}

export default function Account() {
  useTitle('Акаунт')
  const words = useWords()
  const tags = useTags()
  const autoSpeak = useAutoSpeak()
  const accent = useAccent()
  const theme = themePref.use()
  const noVoice = useVoiceMissing()

  return (
    <section className="page-text space-y-5">
      <h1 className="text-2xl font-light tracking-tight sm:text-3xl">Акаунт</h1>

      <CloudAccount />

      <DataSafety words={words.data} tags={tags.data} />

      {/* Only languages with content are offered; while English is the only one, there is nothing to choose. */}
      {availableLangs.length > 1 && (
        <div className="glass flex flex-wrap items-center justify-between gap-3 rounded-3xl p-6">
          <span>
            <span className="block text-lg font-light">Мова навчання</span>
            <span className="block text-xs text-white/55">У кожної мови свій словник, вправи й результати; теги спільні. Сторінка перезавантажиться.</span>
          </span>
          <div className="segmented">
            {availableLangs.map((l) => (
              <button key={l} onClick={() => l !== studyLang && switchLang(l, '/account')} data-on={l === studyLang}>
                {LANGS[l].name}
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="glass flex flex-wrap items-center justify-between gap-3 rounded-3xl p-6">
        <span>
          <span className="block text-lg font-light">Вигляд</span>
          <span className="block text-xs text-white/55">Світла тема зручніша вдень, темна — ввечері. «Як у системі» перемикається разом із телефоном чи комп'ютером.</span>
        </span>
        <div className="segmented">
          <button onClick={() => setTheme('dark')} data-on={theme === 'dark'}>
            Темна
          </button>
          <button onClick={() => setTheme('light')} data-on={theme === 'light'}>
            Світла
          </button>
          <button onClick={() => setTheme('system')} data-on={theme === 'system'}>
            Як у системі
          </button>
        </div>
      </div>

      {canSpeak && (
        <div className="glass space-y-3 rounded-3xl p-6">
          <h2 className="text-lg font-light">Озвучування</h2>
          <label className="flex cursor-pointer items-center justify-between gap-4">
            <span className="text-sm text-white/70">
              Вимовляти слово автоматично під час практики
              <span className="block text-xs text-white/55">Кнопка 🔊 біля слова працює завжди. Налаштування діє на цьому пристрої.</span>
            </span>
            <input type="checkbox" checked={autoSpeak} onChange={(e) => setAutoSpeak(e.target.checked)} className="size-5 shrink-0 accent-accent" />
          </label>
          {langConfig.features.accent && (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <span className="text-sm text-white/70">
                  Вимова
                  <span className="block text-xs text-white/55">Голос, транскрипція й запис для нових слів, правопис у «Тренері письма». Уже збережені записи не змінюються.</span>
                </span>
                <div className="segmented">
                  <button onClick={() => setAccent('GB')} data-on={accent === 'GB'}>
                    Британська
                  </button>
                  <button onClick={() => setAccent('US')} data-on={accent === 'US'}>
                    Американська
                  </button>
                </div>
              </div>
              <button onClick={() => speak(accent === 'US' ? 'Hello! This is how words will sound. Color, center, schedule.' : 'Hello! This is how words will sound. Colour, centre, schedule.')} className="btn-ghost text-sm">
                Перевірити звук
              </button>
            </>
          )}
          {!langConfig.features.accent && !noVoice && SAMPLE[studyLang] && (
            <button onClick={() => speak(SAMPLE[studyLang]!)} className="btn-ghost text-sm">
              Перевірити звук
            </button>
          )}
        </div>
      )}
      {canSpeak && <NoVoiceNote />}

      {hasGrammar && (
      <div className="glass space-y-3 rounded-3xl p-6">
        <h2 className="text-lg font-light">Граматичні вправи</h2>
        <p className="text-sm text-white/50">Скільки запитань давати за одне коло теми і чи переходити далі самому після правильної відповіді. Налаштування діє на цьому пристрої.</p>
        <QuizSettings deckSize />
      </div>
      )}
    </section>
  )
}
