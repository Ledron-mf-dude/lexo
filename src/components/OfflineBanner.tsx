import { useOnline } from '../lib/offline'

/** A quiet line at the top while there is no connection: the dictionary and exercises work, online lookups do not. */
export default function OfflineBanner() {
  const online = useOnline()
  if (online) return null
  return (
    <p role="status" className="mb-3 rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-xs text-white/70">
      Немає мережі. Слова, вправи й прогрес працюють і зберігаються на пристрої; переклади, вимова з Wiktionary і перевірка письма запрацюють, коли мережа повернеться.
    </p>
  )
}
