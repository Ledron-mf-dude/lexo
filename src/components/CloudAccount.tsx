import { useState } from 'react'
import { fmtDate, fmtTime, t } from '../i18n'
import { tr } from '../i18n/react'
import { isPersistent } from '../lib/store/local'
import { resolveConflict, signIn, signOut, syncErrorText, syncNow, useSync, type OwnerInfo, type SyncState } from '../lib/store/sync'

/** The account card of the Account page: sign-in with Google, the account, sync state, sign-out. */
export default function CloudAccount() {
  const s = useSync()
  if (s.user && s.conflict) return <Conflict state={s} other={s.conflict} />
  if (s.user) return <SignedIn state={s} />
  return <Guest state={s} />
}

function who(o: OwnerInfo) {
  return o.email ?? o.name ?? t('cloud.otherAccount')
}

/** «Синхронізовано сьогодні о 14:05.» / «Синхронізовано 3 грудня о 14:05.» */
function syncedAt(ms: number) {
  const d = new Date(ms)
  const time = fmtTime(d)
  if (d.toDateString() === new Date().toDateString()) return t('cloud.syncedToday', { time })
  return t('cloud.syncedOn', { date: fmtDate(d, { day: 'numeric', month: 'long' }), time })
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
      setError(e instanceof Error ? e.message : t('cloud.error.generic'))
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
      <h2 className="text-lg font-light">{t('cloud.guestTitle')}</h2>
      <p className="text-sm text-white/55">{isPersistent() ? t('cloud.guestStored') : t('cloud.guestMemory')}</p>
      {state.available ? (
        state.loading ? (
          <p className="text-sm text-white/55">{t('cloud.restoring')}</p>
        ) : (
          <>
            <p className="text-sm text-white/55">
              {owner
                ? state.pending > 0
                  ? t('cloud.ownerLeftPending', { who: who(owner), n: state.pending })
                  : t('cloud.ownerLeft', { who: who(owner) })
                : t('cloud.signInHint')}
            </p>
            <button onClick={() => void run(signIn)} disabled={busy} className="btn-primary">
              {state.fake ? t('cloud.signInFake') : t('cloud.signIn')}
            </button>
          </>
        )
      ) : (
        <p className="text-xs text-white/45">{t('cloud.notConfigured')}</p>
      )}
      {(error ?? state.error) && <p className="text-sm text-bad">{error ?? syncErrorText(state.error!)}</p>}
    </div>
  )
}

function Status({ state }: { state: SyncState }) {
  const { busy, run } = useAction()
  // The Google sign-in has run out: not a failure, the changes wait on the device.
  const reauth = state.status === 'error' && state.error?.kind === 'reauth'
  let text: string
  if (state.status === 'connecting' || state.status === 'syncing') text = t('cloud.syncing')
  else if (state.status === 'offline') text = t('cloud.offline')
  else if (state.status === 'error') text = state.error ? syncErrorText(state.error) : t('cloud.syncFailed')
  else text = state.lastSync ? syncedAt(state.lastSync) : t('cloud.neverSynced')
  return (
    <div className="space-y-2">
      <p className={`text-sm ${state.status === 'error' && !reauth ? 'text-bad' : 'text-white/60'}`} role="status">
        {text}
        {state.pending > 0 && state.status !== 'syncing' && <span className="block text-xs text-white/45">{t('cloud.pending', { n: state.pending })}</span>}
      </p>
      {reauth ? (
        <button onClick={() => void run(signIn)} disabled={busy} className="btn-primary text-sm">
          {t('cloud.reauth')}
        </button>
      ) : (
        <button onClick={() => void run(syncNow)} disabled={busy || state.status === 'syncing'} className="btn-ghost text-sm">
          {state.status === 'error' ? t('cloud.retry') : t('cloud.syncNow')}
        </button>
      )}
    </div>
  )
}

function SignedIn({ state }: { state: SyncState }) {
  const user = state.user!
  const { busy, error, run } = useAction()
  function eraseAndLeave() {
    const question = state.pending > 0 ? t('cloud.eraseConfirmPending', { n: state.pending }) : t('cloud.eraseConfirm')
    if (window.confirm(question)) void run(() => signOut({ erase: true }))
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
      <p className="text-sm text-white/55">{t('cloud.signedInText')}</p>
      <Status state={state} />
      <div className="flex flex-wrap gap-2 border-t border-white/10 pt-4">
        <button onClick={() => void run(() => signOut())} disabled={busy} className="btn-ghost text-sm">
          {t('cloud.signOut')}
        </button>
        <button onClick={eraseAndLeave} disabled={busy} className="btn-ghost text-sm text-white/60">
          {t('cloud.signOutErase')}
        </button>
      </div>
      <p className="text-xs text-white/45">{t('cloud.signOutHint')}</p>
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
        {t('cloud.conflictTitle')}
      </h2>
      <p className="text-sm text-white/70">
        {tr('cloud.conflictText', { me: user.email ?? user.name ?? '', other: who(other), b: (s) => <b>{s}</b> })}
        {state.pending > 0 && <span className="text-warn"> {t('cloud.conflictPending', { n: state.pending })}</span>}
      </p>
      <div className="grid gap-2 sm:grid-cols-3">
        <button onClick={() => void run(() => resolveConflict('replace'))} disabled={busy} className="btn-primary text-sm">
          {user.email != null ? t('cloud.replaceWith', { email: user.email }) : t('cloud.replace')}
        </button>
        <button onClick={() => void run(() => resolveConflict('merge'))} disabled={busy} className="btn-ghost text-sm">
          {t('cloud.merge')}
        </button>
        <button onClick={() => void run(() => resolveConflict('cancel'))} disabled={busy} className="btn-ghost text-sm">
          {t('cloud.cancelSignIn')}
        </button>
      </div>
      <p className="text-xs text-white/45">{t('cloud.conflictHint', { other: who(other) })}</p>
      {error && <p className="text-sm text-bad">{error}</p>}
    </div>
  )
}
