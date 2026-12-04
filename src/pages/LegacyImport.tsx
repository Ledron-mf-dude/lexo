import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { importLegacy, LEGACY_AVAILABLE, LegacyError, storedLegacySession, type LegacyProgress, type LegacyResult, type LegacySignIn } from '../lib/legacyImport'
import { ANSWER, count, SCHEDULE, TAG, WORD } from '../lib/plural'
import { useSync } from '../lib/store/sync'
import type { LegacyTable } from '../lib/store/legacy'
import { useTitle } from '../lib/useTitle'

const TABLE_NAMES: Record<LegacyTable, string> = {
  words: 'Слова',
  tags: 'Теги',
  word_tags: 'Теги слів',
  progress: 'Розклад повторень',
  review_log: 'Відповіді в практиці слів',
  exercise_log: 'Відповіді у вправах',
}

/** «Перенести дані зі старого акаунта»: the words, progress and answers of the Supabase account, onto this device. */
export default function LegacyImport() {
  useTitle('Перенесення зі старого акаунта')
  const sync = useSync()
  const [stored] = useState(storedLegacySession)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [progress, setProgress] = useState<LegacyProgress[]>([])
  const [result, setResult] = useState<LegacyResult | null>(null)
  const emailRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (!stored) emailRef.current?.focus({ preventScroll: true })
  }, [stored])

  async function run(how: LegacySignIn) {
    setBusy(true)
    setError(null)
    setResult(null)
    setProgress([])
    try {
      const r = await importLegacy(how, (p) => setProgress((list) => [...list.filter((x) => x.table !== p.table), p]))
      setResult(r)
      setPassword('')
    } catch (e) {
      setError(e instanceof LegacyError ? e.message : 'Щось пішло не так. Спробуйте ще раз.')
    } finally {
      setBusy(false)
    }
  }

  function submit(e: FormEvent) {
    e.preventDefault()
    if (!email.trim() || !password) {
      setError('Введіть пошту й пароль старого акаунта.')
      return
    }
    void run({ email, password })
  }

  if (!LEGACY_AVAILABLE)
    return (
      <section className="page-text space-y-4">
        <h1 className="text-2xl font-light tracking-tight sm:text-3xl">Перенесення зі старого акаунта</h1>
        <p className="text-white/60">У цій збірці перенесення не налаштоване.</p>
        <Link to="/account" className="btn-ghost inline-block">
          До акаунта
        </Link>
      </section>
    )

  return (
    <section className="page-text space-y-5">
      <div className="space-y-2">
        <Link to="/account" className="text-sm text-white/55 hover:text-white">
          ← Акаунт
        </Link>
        <h1 className="text-2xl font-light tracking-tight sm:text-3xl">Перенесення зі старого акаунта</h1>
        <p className="text-sm text-white/60">
          Раніше Lexo зберігав слова на сервері, і для входу були пошта й пароль. Увійдіть тим акаунтом один раз: слова, теги, прогрес і всі
          відповіді перейдуть на цей пристрій
          {sync.user ? ', а звідти — у ваш акаунт Google' : sync.available ? '. Після входу через Google вони потраплять і в хмару' : ''}.
        </p>
        <p className="text-xs text-white/45">
          Повторне перенесення нічого не подвоює й не скасовує змін, зроблених уже тут. Слово, яке ви вже додали на цьому пристрої, лишається
          своє, а його старі відповіді приєднуються до нього. Пароль нікуди не зберігається.
        </p>
      </div>

      {!result && (
        <div className="glass space-y-4 rounded-3xl p-6">
          {stored && (
            <div className="space-y-2 border-b border-white/10 pb-4">
              <p className="text-sm text-white/70">
                У цьому браузері ще збережено вхід у старий акаунт{stored.email ? <b> {stored.email}</b> : ''}.
              </p>
              <button onClick={() => void run({ stored: true })} disabled={busy} className="btn-primary">
                Перенести дані цього акаунта
              </button>
            </div>
          )}
          <form onSubmit={submit} className="space-y-3">
            {stored && <p className="text-sm text-white/55">Або увійдіть поштою й паролем:</p>}
            <input
              ref={emailRef}
              type="email"
              autoComplete="email"
              placeholder="Пошта старого акаунта"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              disabled={busy}
              className="field"
            />
            <input
              type="password"
              autoComplete="current-password"
              placeholder="Пароль"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              disabled={busy}
              className="field"
            />
            <button disabled={busy} className={stored ? 'btn-ghost' : 'btn-primary'}>
              {busy ? 'Переносимо…' : 'Увійти й перенести'}
            </button>
          </form>
          <p className="text-xs text-white/45">
            Відновити забутий пароль тут не вийде: старий сервер більше не надсилає листів для зміни пароля. Якщо пароль загубився, напишіть
            власникові Lexo.
          </p>
          {error && (
            <p className="text-sm text-bad" role="alert">
              {error}
            </p>
          )}
        </div>
      )}

      {progress.length > 0 && (busy || result) && (
        <div className="glass space-y-2 rounded-3xl p-6" role="status">
          <h2 className="text-lg font-light">{busy ? 'Читаємо дані…' : 'Прочитано'}</h2>
          <ul className="space-y-1 text-sm text-white/65">
            {progress.map((p) => (
              <li key={p.table} className="flex justify-between gap-3">
                <span>{TABLE_NAMES[p.table]}</span>
                <span className="tabular-nums text-white/50">{p.total !== null ? `${p.read} з ${p.total}` : p.read}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {result && <Done result={result} signedIn={sync.user !== null} available={sync.available} />}
    </section>
  )
}

function Done({ result, signedIn, available }: { result: LegacyResult; signedIn: boolean; available: boolean }) {
  const a = result.added
  const answers = a.reviews + a.answers
  const nothing = a.words + a.tags + a.progress + answers === 0
  const parts = [
    a.words > 0 && count(a.words, WORD),
    a.tags > 0 && count(a.tags, TAG),
    a.progress > 0 && count(a.progress, SCHEDULE),
    answers > 0 && count(answers, ANSWER),
  ].filter(Boolean)
  return (
    <div className="glass space-y-3 rounded-3xl p-6">
      <h2 className="text-lg font-light">{nothing ? 'Усе вже на пристрої' : 'Дані перенесено'}</h2>
      <p className="text-sm text-white/70">
        {nothing
          ? `Дані акаунта ${result.email ?? ''} уже були на цьому пристрої, нового нічого не додано.`
          : `З акаунта ${result.email ?? ''} додано: ${parts.join(', ')}.`}
      </p>
      {(result.matched.words > 0 || result.matched.tags > 0) && (
        <p className="text-sm text-white/55">
          Уже були на пристрої під тією самою назвою:{' '}
          {[result.matched.words > 0 && count(result.matched.words, WORD), result.matched.tags > 0 && count(result.matched.tags, TAG)].filter(Boolean).join(', ')}. Їх
          не подвоєно.
        </p>
      )}
      <p className="text-sm text-white/55">
        {signedIn
          ? 'Дані відправляються у ваш акаунт Google; стан видно на сторінці «Акаунт».'
          : available
            ? 'Увійдіть через Google на сторінці «Акаунт», щоб дані мали копію в хмарі й були на інших пристроях.'
            : 'Дані лежать на цьому пристрої. Збережіть резервну копію файлом на сторінці «Акаунт».'}{' '}
        Зі старого акаунта ви вже вийшли.
      </p>
      <div className="flex flex-wrap gap-2">
        <Link to="/words" className="btn-primary">
          До слів
        </Link>
        <Link to="/account" className="btn-ghost">
          До акаунта
        </Link>
      </div>
    </div>
  )
}
