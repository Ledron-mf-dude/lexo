import { useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { t, type MessageKey } from '../i18n'
import { BackupError, exportBackup, restoreBackup, type BackupErrorKind, type RestoreResult } from '../lib/backupFile'
import { requestPersistence, usePersistence } from '../lib/dataGuard'
import { LEGACY_AVAILABLE } from '../lib/legacyImport'
import { useSync } from '../lib/store/sync'
import type { Tag } from '../types'
import type { WordWithTags } from '../lib/store/model'
import { downloadText, wordsToText } from '../lib/wordsExport'

const BACKUP_ERRORS: Record<BackupErrorKind, MessageKey> = {
  notJson: 'backup.error.notJson',
  notBackup: 'backup.error.notBackup',
  noVersion: 'backup.error.noVersion',
  newer: 'backup.error.newer',
  noData: 'backup.error.noData',
  broken: 'backup.error.broken',
}

/** Account → «Збереження даних»: whether the browser keeps the data, a backup file both ways, the old account. */
export default function DataSafety({ words, tags }: { words: WordWithTags[] | undefined; tags: Tag[] | undefined }) {
  const persistence = usePersistence()
  const sync = useSync()
  const fileRef = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null)

  async function save() {
    setBusy(true)
    setMessage(null)
    try {
      await exportBackup()
    } catch {
      setMessage({ ok: false, text: t('dataSafety.saveFailed') })
    } finally {
      setBusy(false)
    }
  }

  async function restore(file: File | undefined) {
    if (!file) return
    setBusy(true)
    setMessage(null)
    try {
      const r = await restoreBackup(await file.text())
      setMessage({ ok: true, text: describe(r, sync.user !== null) })
    } catch (e) {
      setMessage({ ok: false, text: e instanceof BackupError ? t(BACKUP_ERRORS[e.kind]) : t('dataSafety.readFailed') })
    } finally {
      setBusy(false)
      if (fileRef.current) fileRef.current.value = ''
    }
  }

  function exportWords() {
    if (!words || !tags) return
    downloadText(`lexo-words-${new Date().toISOString().slice(0, 10)}.txt`, wordsToText(words, tags))
  }

  return (
    <div id="backup" className="glass space-y-4 rounded-3xl p-6">
      <h2 className="text-lg font-light">{t('dataSafety.title')}</h2>

      <div className="space-y-2">
        <p className="text-sm text-white/70">
          {persistence === 'persisted'
            ? t('dataSafety.persisted')
            : persistence === 'unsupported'
              ? t('dataSafety.unsupported')
              : t('dataSafety.notPersisted')}
        </p>
        {persistence === 'not-persisted' && (
          <button onClick={() => void requestPersistence()} className="btn-ghost text-sm">
            {t('dataSafety.askPersist')}
          </button>
        )}
        {persistence === 'not-persisted' && <p className="text-xs text-white/45">{t('dataSafety.askPersistHint')}</p>}
      </div>

      <div className="space-y-2 border-t border-white/10 pt-4">
        <h3 className="font-light">{t('dataSafety.backupTitle')}</h3>
        <p className="text-sm text-white/55">{sync.user ? t('dataSafety.backupTextCloud') : t('dataSafety.backupText')}</p>
        <div className="flex flex-wrap gap-2">
          <button onClick={() => void save()} disabled={busy} className="btn-primary text-sm">
            {t('dataSafety.save')}
          </button>
          <button onClick={() => fileRef.current?.click()} disabled={busy} className="btn-ghost text-sm">
            {t('dataSafety.restore')}
          </button>
          <input ref={fileRef} type="file" accept=".json,application/json" className="hidden" onChange={(e) => void restore(e.target.files?.[0])} />
        </div>
        {message && (
          <p className={`text-sm ${message.ok ? 'text-good' : 'text-bad'}`} role="status">
            {message.text}
          </p>
        )}
      </div>

      <div className="space-y-2 border-t border-white/10 pt-4">
        <h3 className="font-light">{t('dataSafety.wordsTitle')}</h3>
        <p className="text-sm text-white/55">{t('dataSafety.wordsText')}</p>
        <button onClick={exportWords} disabled={!words || !tags} className="btn-ghost text-sm">
          {words ? t('dataSafety.exportWords', { n: words.length }) : t('dataSafety.loading')}
        </button>
      </div>

      {LEGACY_AVAILABLE && (
        <div className="space-y-2 border-t border-white/10 pt-4">
          <h3 className="font-light">{t('dataSafety.legacyTitle')}</h3>
          <p className="text-sm text-white/55">{t('dataSafety.legacyText')}</p>
          <Link to="/account/import" className="btn-ghost inline-block text-sm">
            {t('dataSafety.legacyLink')}
          </Link>
        </div>
      )}
    </div>
  )
}

function describe(r: RestoreResult, signedIn: boolean): string {
  const taken = Object.values(r.taken).reduce((a, b) => a + b, 0)
  const parts: string[] = []
  // Whole sentences, one after another.
  parts.push(taken > 0 ? t('dataSafety.restored', { n: taken }) : t('dataSafety.nothingNew'))
  if (r.same > 0 && taken > 0) parts.push(t('dataSafety.same', { n: r.same }))
  if (r.device > 0) parts.push(t('dataSafety.deviceRestored'))
  if (r.skipped > 0) parts.push(t('dataSafety.skipped', { n: r.skipped }))
  if (taken > 0 && signedIn) parts.push(t('dataSafety.sending'))
  return parts.join(' ')
}
