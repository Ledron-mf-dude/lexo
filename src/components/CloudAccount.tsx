import { useState } from 'react'
import { CHANGE, count } from '../lib/plural'
import { isPersistent } from '../lib/store/local'
import { resolveConflict, signIn, signOut, syncNow, useSync, type OwnerInfo, type SyncState } from '../lib/store/sync'

/** The account card of the Account page: sign-in with Google, the account, sync state, sign-out. */
export default function CloudAccount() {
  const s = useSync()
  if (s.user && s.conflict) return <Conflict state={s} other={s.conflict} />
  if (s.user) return <SignedIn state={s} />
  return <Guest state={s} />
}

function who(o: OwnerInfo) {
  return o.email ?? o.name ?? 'іншого акаунта'
}

function when(ms: number) {
  const d = new Date(ms)
  const time = d.toLocaleTimeString('uk-UA', { hour: '2-digit', minute: '2-digit' })
  if (d.toDateString() === new Date().toDateString()) return `сьогодні о ${time}`
  return `${d.toLocaleDateString('uk-UA', { day: 'numeric', month: 'long' })} о ${time}`
}

/** Runs an action with a busy flag and shows its error. */
function useAction() {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  async function run(fn: () => Promise<unknown>) {
    setBusy(true)
    setError(null)
    try {
      await fn()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Щось пішло не так. Спробуйте ще раз.')
    } finally {
      setBusy(false)
    }
  }
  return { busy, error, run }
}

function Guest({ state }: { state: SyncState }) {
  const { busy, error, run } = useAction()
  const owner = state.owner
  return (
    <div className="glass space-y-3 rounded-3xl p-6">
      <h2 className="text-lg font-light">Дані на цьому пристрої</h2>
      <p className="text-sm text-white/55">
        {isPersistent()
          ? 'Вхід не потрібен: слова, прогрес і відповіді зберігаються в цьому браузері й працюють без мережі.'
          : 'Браузер не дозволяє зберігати дані (можливо, це приватне вікно): після закриття вкладки слова й прогрес зникнуть.'}
      </p>
      {state.available ? (
        state.loading ? (
          <p className="text-sm text-white/55">Відновлюємо вхід…</p>
        ) : (
          <>
            <p className="text-sm text-white/55">
              {owner
                ? `Тут лишилися дані акаунта ${who(owner)}. Увійдіть ним знову, щоб синхронізувати зміни${state.pending > 0 ? ` (не відправлено: ${count(state.pending, CHANGE)})` : ''}.`
                : 'Увійдіть через Google, щоб мати резервну копію в хмарі й ті самі слова та прогрес на телефоні й комп’ютері. Усе, що вже є на пристрої, перейде в акаунт.'}
            </p>
            <button onClick={() => void run(signIn)} disabled={busy} className="btn-primary">
              {state.fake ? 'Увійти (тестова хмара)' : 'Увійти через Google'}
            </button>
          </>
        )
      ) : (
        <p className="text-xs text-white/45">Вхід і синхронізація між пристроями в цій збірці не налаштовані.</p>
      )}
      {(error ?? state.error) && <p className="text-sm text-bad">{error ?? state.error}</p>}
    </div>
  )
}

function Status({ state }: { state: SyncState }) {
  const { busy, run } = useAction()
  let text: string
  if (state.status === 'connecting' || state.status === 'syncing') text = 'Синхронізація…'
  else if (state.status === 'offline') text = 'Немає зв’язку з хмарою: зміни збережені на пристрої й відправляться, коли мережа повернеться.'
  else if (state.status === 'error') text = state.error ?? 'Не вдалося синхронізувати.'
  else text = state.lastSync ? `Синхронізовано ${when(state.lastSync)}.` : 'Ще не синхронізовано.'
  return (
    <div className="space-y-2">
      <p className={`text-sm ${state.status === 'error' ? 'text-bad' : 'text-white/60'}`} role="status">
        {text}
        {state.pending > 0 && state.status !== 'syncing' && <span className="block text-xs text-white/45">Ще не відправлено: {count(state.pending, CHANGE)}.</span>}
      </p>
      <button onClick={() => void run(syncNow)} disabled={busy || state.status === 'syncing'} className="btn-ghost text-sm">
        {state.status === 'error' ? 'Повторити' : 'Синхронізувати зараз'}
      </button>
    </div>
  )
}

function SignedIn({ state }: { state: SyncState }) {
  const user = state.user!
  const { busy, error, run } = useAction()
  function eraseAndLeave() {
    const unsent = state.pending > 0 ? ` ${count(state.pending, CHANGE)} ще не відправлено в хмару і буде втрачено.` : ''
    if (window.confirm(`Вийти й видалити слова, прогрес і відповіді з цього пристрою? У хмарі акаунта вони лишаться.${unsent}`)) void run(() => signOut({ erase: true }))
  }
  return (
    <div className="glass space-y-4 rounded-3xl p-6">
      <div className="flex items-center gap-3">
        {user.photo ? (
          <img src={user.photo} alt="" referrerPolicy="no-referrer" className="size-12 shrink-0 rounded-full" />
        ) : (
          <span className="grid size-12 shrink-0 place-items-center rounded-full bg-white/10 text-lg">{(user.name || user.email || '?')[0].toUpperCase()}</span>
        )}
        <span className="min-w-0">
          {user.name && <span className="block truncate text-lg font-light">{user.name}</span>}
          {user.email && <span className="block truncate text-sm text-white/55">{user.email}</span>}
        </span>
      </div>
      <p className="text-sm text-white/55">Слова, прогрес і відповіді зберігаються на пристрої та синхронізуються з хмарою акаунта.</p>
      <Status state={state} />
      <div className="flex flex-wrap gap-2 border-t border-white/10 pt-4">
        <button onClick={() => void run(() => signOut())} disabled={busy} className="btn-ghost text-sm">
          Вийти
        </button>
        <button onClick={eraseAndLeave} disabled={busy} className="btn-ghost text-sm text-white/60">
          Вийти й стерти дані з пристрою
        </button>
      </div>
      <p className="text-xs text-white/45">Після виходу дані лишаються на пристрої й працюють без входу; зміни потраплять у хмару, коли ви ввійдете знову.</p>
      {error && <p className="text-sm text-bad">{error}</p>}
    </div>
  )
}

function Conflict({ state, other }: { state: SyncState; other: OwnerInfo }) {
  const user = state.user!
  const { busy, error, run } = useAction()
  return (
    <div className="glass space-y-3 rounded-3xl border border-warn/40 p-6" role="alertdialog" aria-labelledby="conflict-title">
      <h2 id="conflict-title" className="text-lg font-light">
        На пристрої дані іншого акаунта
      </h2>
      <p className="text-sm text-white/70">
        Ви ввійшли як <b>{user.email ?? user.name}</b>, а слова й прогрес на цьому пристрої належать акаунту <b>{who(other)}</b>. Синхронізація чекає на ваше рішення.
        {state.pending > 0 && <span className="text-warn"> Ще не відправлено в хмару того акаунта: {count(state.pending, CHANGE)}.</span>}
      </p>
      <div className="grid gap-2 sm:grid-cols-3">
        <button onClick={() => void run(() => resolveConflict('replace'))} disabled={busy} className="btn-primary text-sm">
          Замінити даними {user.email ?? 'цього акаунта'}
        </button>
        <button onClick={() => void run(() => resolveConflict('merge'))} disabled={busy} className="btn-ghost text-sm">
          Об’єднати з цим акаунтом
        </button>
        <button onClick={() => void run(() => resolveConflict('cancel'))} disabled={busy} className="btn-ghost text-sm">
          Скасувати вхід
        </button>
      </div>
      <p className="text-xs text-white/45">
        «Замінити» прибирає з пристрою дані {who(other)} (у його хмарі лишається те, що вже відправлено) і завантажує дані цього акаунта. «Об’єднати» додає все з пристрою в цей акаунт.
      </p>
      {error && <p className="text-sm text-bad">{error}</p>}
    </div>
  )
}
