import { useState } from 'react'
import { Link } from 'react-router-dom'
import { t } from '../i18n'
import { dismissHint, useDataCounts, useHintState, worthKeeping } from '../lib/dataGuard'
import { signIn, useSync } from '../lib/store/sync'

/** A backup file this recent makes the backup advice unnecessary for now. */
const BACKUP_FRESH = 30 * 86_400_000

/**
 * A gentle hint for a guest with something to lose (lib/dataGuard.ts): sign in, or keep a backup file. «Не зараз»
 * hides it on this device for good. Without sign-in in this build only the backup advice is given, and it rests
 * while the last backup is recent.
 */
export default function GuestDataHint() {
  const sync = useSync()
  const counts = useDataCounts()
  const hint = useHintState()
  const [now] = useState(Date.now)
  if (hint.dismissed || sync.user || sync.loading || sync.owner || !worthKeeping(counts)) return null
  if (!sync.available && hint.backupAt !== null && now - hint.backupAt < BACKUP_FRESH) return null

  const what =
    counts.words > 0 && counts.answers > 0
      ? t('guestHint.what.both', { words: counts.words, answers: counts.answers })
      : counts.words > 0
        ? t('guestHint.what.words', { n: counts.words })
        : t('guestHint.what.answers', { n: counts.answers })
  return (
    <aside className="glass mb-4 space-y-2 rounded-3xl p-3 text-sm sm:p-4" aria-label={t('guestHint.label')}>
      <p className="text-white/70">{t('guestHint.text', { what, cloud: sync.available ? 'yes' : 'no' })}</p>
      <div className="flex flex-wrap gap-2">
        {sync.available && (
          <button onClick={() => void signIn()} className="btn-primary text-sm">
            {sync.fake ? t('guestHint.signInFake') : t('guestHint.signIn')}
          </button>
        )}
        <Link to="/account" className={`${sync.available ? 'btn-ghost' : 'btn-primary'} text-sm`}>
          {t('guestHint.backup')}
        </Link>
        <button onClick={dismissHint} className="btn-ghost text-sm text-white/55">
          {t('guestHint.notNow')}
        </button>
      </div>
    </aside>
  )
}
