import { useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { BackupError, exportBackup, restoreBackup, type RestoreResult } from '../lib/backupFile'
import { requestPersistence, usePersistence } from '../lib/dataGuard'
import { LEGACY_AVAILABLE } from '../lib/legacyImport'
import { count, RECORD } from '../lib/plural'
import { useSync } from '../lib/store/sync'
import type { Tag } from '../types'
import type { WordWithTags } from '../lib/store/model'
import { downloadText, wordsToText } from '../lib/wordsExport'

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
      setMessage({ ok: false, text: 'Не вдалося зберегти файл. Спробуйте ще раз.' })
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
      setMessage({ ok: false, text: e instanceof BackupError ? e.message : 'Не вдалося прочитати файл.' })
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
      <h2 className="text-lg font-light">Збереження даних</h2>

      <div className="space-y-2">
        <p className="text-sm text-white/70">
          {persistence === 'persisted'
            ? 'Сховище захищене: браузер не очистить дані Lexo сам, навіть коли бракуватиме місця.'
            : persistence === 'unsupported'
              ? 'Цей браузер не повідомляє, чи захищене сховище. Він може очистити дані сайту, яким довго не користувались.'
              : 'Сховище не захищене: браузер може очистити дані сайту, яким довго не користувались, або коли бракує місця.'}
        </p>
        {persistence === 'not-persisted' && (
          <button onClick={() => void requestPersistence()} className="btn-ghost text-sm">
            Попросити браузер зберігати дані
          </button>
        )}
        {persistence === 'not-persisted' && (
          <p className="text-xs text-white/45">Браузер вирішує сам: частіше погоджується для сайту, встановленого як застосунок або доданого в закладки.</p>
        )}
      </div>

      <div className="space-y-2 border-t border-white/10 pt-4">
        <h3 className="font-light">Резервна копія файлом</h3>
        <p className="text-sm text-white/55">
          Усі слова, теги, прогрес, відповіді, результати тесту рівня й читання в одному файлі. Відновлення додає з файлу лише те, чого на
          пристрої немає або що тут старіше, тож свіжіші зміни не пропадуть.{sync.user ? ' Відновлене потрапить і в хмару акаунта.' : ''}
        </p>
        <div className="flex flex-wrap gap-2">
          <button onClick={() => void save()} disabled={busy} className="btn-primary text-sm">
            Зберегти копію
          </button>
          <button onClick={() => fileRef.current?.click()} disabled={busy} className="btn-ghost text-sm">
            Відновити з файлу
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
        <h3 className="font-light">Слова текстом</h3>
        <p className="text-sm text-white/55">Слова, переклади й теги без прогресу. Такий файл можна імпортувати на сторінці «Слова» або передати іншій людині.</p>
        <button onClick={exportWords} disabled={!words || !tags} className="btn-ghost text-sm">
          {words ? `Експортувати слова (${words.length})` : 'Завантаження…'}
        </button>
      </div>

      {LEGACY_AVAILABLE && (
        <div className="space-y-2 border-t border-white/10 pt-4">
          <h3 className="font-light">Старий акаунт з паролем</h3>
          <p className="text-sm text-white/55">Якщо ви входили в Lexo поштою й паролем, перенесіть звідти слова, прогрес і відповіді.</p>
          <Link to="/account/import" className="btn-ghost inline-block text-sm">
            Перенести дані зі старого акаунта
          </Link>
        </div>
      )}
    </div>
  )
}

function describe(r: RestoreResult, signedIn: boolean): string {
  const taken = Object.values(r.taken).reduce((a, b) => a + b, 0)
  const parts: string[] = []
  parts.push(taken > 0 ? `Відновлено: ${count(taken, RECORD)}.` : 'Нового у файлі немає: усе вже є на пристрої.')
  if (r.same > 0 && taken > 0) parts.push(`Уже були на пристрої: ${count(r.same, RECORD)}.`)
  if (r.device > 0) parts.push('Відновлено й результати тесту рівня, читання чи письма.')
  if (r.skipped > 0) parts.push(`Пошкоджені й пропущені: ${count(r.skipped, RECORD)}.`)
  if (taken > 0 && signedIn) parts.push('Зміни відправляються в хмару.')
  return parts.join(' ')
}
