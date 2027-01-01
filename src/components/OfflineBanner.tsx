import { Link, useLocation } from 'react-router-dom'
import { t } from '../i18n'
import { useOnline } from '../lib/offline'
import { useSync } from '../lib/store/sync'

const LINE = 'mb-3 rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-xs text-white/70'

/**
 * A quiet line at the top while there is no connection (the dictionary and exercises work, online lookups do not),
 * and when sync needs attention: it failed, or the device holds another account's data.
 */
export default function OfflineBanner() {
  const online = useOnline()
  const sync = useSync()
  const onAccount = useLocation().pathname === '/account'

  if (!online)
    return (
      <p role="status" className={LINE}>
        {sync.user && sync.pending > 0 ? t('offline.textPending', { n: sync.pending }) : t('offline.text')}
      </p>
    )
  if (onAccount || !sync.user) return null
  if (sync.conflict)
    return (
      <p role="status" className={LINE}>
        {t('offline.conflict')}{' '}
        <Link to="/account" className="text-accent underline">
          {t('offline.resolve')}
        </Link>
      </p>
    )
  if (sync.status === 'error' && sync.error?.kind === 'reauth')
    return (
      <p role="status" className={LINE}>
        {t('offline.reauth')}{' '}
        <Link to="/account" className="text-accent underline">
          {t('cloud.reauth')}
        </Link>
      </p>
    )
  if (sync.status === 'error')
    return (
      <p role="status" className={LINE}>
        {t('offline.syncError')}{' '}
        <Link to="/account" className="text-accent underline">
          {t('offline.details')}
        </Link>
      </p>
    )
  return null
}
