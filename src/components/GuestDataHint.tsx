import { useState } from 'react'
import { Link } from 'react-router-dom'
import { dismissHint, useDataCounts, useHintState, worthKeeping } from '../lib/dataGuard'
import { ANSWER, count, WORD } from '../lib/plural'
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

  const what = [counts.words > 0 && count(counts.words, WORD), counts.answers > 0 && count(counts.answers, ANSWER)].filter(Boolean).join(' і ')
  return (
    <aside className="glass mb-4 space-y-2 rounded-3xl p-4 text-sm" aria-label="Збереження даних">
      <p className="text-white/70">
        На цьому пристрої вже {what}. Браузер може очистити дані сайту, яким довго не користувались, а з телефоном вони можуть загубитися.{' '}
        {sync.available ? 'Увійдіть через Google, щоб мати копію в хмарі, або збережіть резервну копію файлом.' : 'Збережіть резервну копію файлом, щоб не втратити їх.'}
      </p>
      <div className="flex flex-wrap gap-2">
        {sync.available && (
          <button onClick={() => void signIn()} className="btn-primary text-sm">
            {sync.fake ? 'Увійти (тестова хмара)' : 'Увійти через Google'}
          </button>
        )}
        <Link to="/account" className={`${sync.available ? 'btn-ghost' : 'btn-primary'} text-sm`}>
          Резервна копія
        </Link>
        <button onClick={dismissHint} className="btn-ghost text-sm text-white/55">
          Не зараз
        </button>
      </div>
    </aside>
  )
}
