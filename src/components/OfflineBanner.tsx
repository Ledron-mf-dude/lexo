import { Link, useLocation } from 'react-router-dom'
import { useOnline } from '../lib/offline'
import { CHANGE, count } from '../lib/plural'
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
        Немає мережі. Слова, вправи й прогрес працюють і зберігаються на пристрої; переклади, вимова з Wiktionary і перевірка письма запрацюють, коли мережа повернеться.
        {sync.user && sync.pending > 0 && ` Зміни, ще не відправлені в хмару (${count(sync.pending, CHANGE)}), підуть туди тоді ж.`}
      </p>
    )
  if (onAccount || !sync.user) return null
  if (sync.conflict)
    return (
      <p role="status" className={LINE}>
        Синхронізація чекає на рішення: на пристрої дані іншого акаунта.{' '}
        <Link to="/account" className="text-accent underline">
          Вирішити
        </Link>
      </p>
    )
  if (sync.status === 'error')
    return (
      <p role="status" className={LINE}>
        Не вдалося синхронізувати з хмарою; дані збережені на пристрої.{' '}
        <Link to="/account" className="text-accent underline">
          Докладніше
        </Link>
      </p>
    )
  return null
}
