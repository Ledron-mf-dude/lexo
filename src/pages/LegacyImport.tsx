import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { t, type MessageKey } from '../i18n'
import { tr } from '../i18n/react'
import { importLegacy, LEGACY_AVAILABLE, LegacyError, storedLegacySession, type LegacyProgress, type LegacyResult, type LegacySignIn } from '../lib/legacyImport'
import { useSync } from '../lib/store/sync'
import type { LegacyTable } from '../lib/store/legacy'
import { useTitle } from '../lib/useTitle'

const TABLE_NAMES: Record<LegacyTable, MessageKey> = {
  words: 'legacy.table.words',
  tags: 'legacy.table.tags',
  word_tags: 'legacy.table.wordTags',
  progress: 'legacy.table.progress',
  review_log: 'legacy.table.reviewLog',
  exercise_log: 'legacy.table.exerciseLog',
}

/** «Перенести дані зі старого акаунта»: the words, progress and answers of the Supabase account, onto this device. */
export default function LegacyImport() {
  useTitle(t('legacy.title'))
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
      setError(e instanceof LegacyError ? e.message : t('legacy.error.generic'))
    } finally {
      setBusy(false)
    }
  }

  function submit(e: FormEvent) {
    e.preventDefault()
    if (!email.trim() || !password) {
      setError(t('legacy.error.empty'))
      return
    }
    void run({ email, password })
  }

  if (!LEGACY_AVAILABLE)
    return (
      <section className="page-text space-y-4">
        <h1 className="text-2xl font-light tracking-tight sm:text-3xl">{t('legacy.title')}</h1>
        <p className="text-white/60">{t('legacy.notConfigured')}</p>
        <Link to="/account" className="btn-ghost inline-block">
          {t('legacy.toAccount')}
        </Link>
      </section>
    )

  return (
    <section className="page-text space-y-5">
      <div className="space-y-2">
        <Link to="/account" className="text-sm text-white/55 hover:text-white">
          {t('legacy.back')}
        </Link>
        <h1 className="text-2xl font-light tracking-tight sm:text-3xl">{t('legacy.title')}</h1>
        <p className="text-sm text-white/60">{sync.user ? t('legacy.introSignedIn') : sync.available ? t('legacy.introCanSignIn') : t('legacy.intro')}</p>
        <p className="text-xs text-white/45">{t('legacy.again')}</p>
      </div>

      {!result && (
        <div className="glass space-y-4 rounded-3xl p-6">
          {stored && (
            <div className="space-y-2 border-b border-white/10 pb-4">
              <p className="text-sm text-white/70">
                {stored.email ? tr('legacy.storedAs', { email: stored.email, b: (s) => <b>{s}</b> }) : t('legacy.stored')}
              </p>
              <button onClick={() => void run({ stored: true })} disabled={busy} className="btn-primary">
                {t('legacy.importStored')}
              </button>
            </div>
          )}
          <form onSubmit={submit} className="space-y-3">
            {stored && <p className="text-sm text-white/55">{t('legacy.orSignIn')}</p>}
            <input
              ref={emailRef}
              type="email"
              autoComplete="email"
              placeholder={t('legacy.email')}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              disabled={busy}
              className="field"
            />
            <input
              type="password"
              autoComplete="current-password"
              placeholder={t('legacy.password')}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              disabled={busy}
              className="field"
            />
            <button disabled={busy} className={stored ? 'btn-ghost' : 'btn-primary'}>
              {busy ? t('legacy.importing') : t('legacy.signInImport')}
            </button>
          </form>
          <p className="text-xs text-white/45">{t('legacy.noRecovery')}</p>
          {error && (
            <p className="text-sm text-bad" role="alert">
              {error}
            </p>
          )}
        </div>
      )}

      {progress.length > 0 && (busy || result) && (
        <div className="glass space-y-2 rounded-3xl p-6" role="status">
          <h2 className="text-lg font-light">{busy ? t('legacy.reading') : t('legacy.read')}</h2>
          <ul className="space-y-1 text-sm text-white/65">
            {progress.map((p) => (
              <li key={p.table} className="flex justify-between gap-3">
                <span>{t(TABLE_NAMES[p.table])}</span>
                <span className="tabular-nums text-white/50">{p.total !== null ? t('legacy.progressOf', { read: p.read, total: p.total }) : p.read}</span>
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
  // A list of counted items («5 слів, 3 теги»): each item is a whole message, the list is joined as the language does.
  const parts = [
    a.words > 0 && t('legacy.count.words', { n: a.words }),
    a.tags > 0 && t('legacy.count.tags', { n: a.tags }),
    a.progress > 0 && t('legacy.count.schedules', { n: a.progress }),
    answers > 0 && t('legacy.count.answers', { n: answers }),
  ].filter(Boolean)
  const matched = [result.matched.words > 0 && t('legacy.count.words', { n: result.matched.words }), result.matched.tags > 0 && t('legacy.count.tags', { n: result.matched.tags })].filter(Boolean)
  const email = result.email ?? ''
  return (
    <div className="glass space-y-3 rounded-3xl p-6">
      <h2 className="text-lg font-light">{nothing ? t('legacy.done.nothingTitle') : t('legacy.done.title')}</h2>
      <p className="text-sm text-white/70">
        {nothing ? t('legacy.done.nothing', { email }) : t('legacy.done.added', { email, list: parts.join(t('legacy.listSeparator')) })}
      </p>
      {matched.length > 0 && <p className="text-sm text-white/55">{t('legacy.done.matched', { list: matched.join(t('legacy.listSeparator')) })}</p>}
      <p className="text-sm text-white/55">
        {signedIn ? t('legacy.done.signedIn') : available ? t('legacy.done.canSignIn') : t('legacy.done.noCloud')}
      </p>
      <div className="flex flex-wrap gap-2">
        <Link to="/words" className="btn-primary">
          {t('legacy.toWords')}
        </Link>
        <Link to="/account" className="btn-ghost">
          {t('legacy.toAccount')}
        </Link>
      </div>
    </div>
  )
}
