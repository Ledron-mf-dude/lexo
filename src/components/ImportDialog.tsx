import { useState, type ChangeEvent } from 'react'
import { ACCEPTED_FILES, parseFiles, parsePasted, type ParseResult } from '../lib/importFormats'
import { studyLang } from '../lib/lang'
import { t } from '../i18n'
import { tr } from '../i18n/react'
import { useImportWords } from '../lib/queries'
import { loadTopicDictionary, suggestTags } from '../lib/tagTaxonomy'
import { fillFor, loadWordDetails } from '../lib/wordDetails'

interface Props {
  onClose: () => void
}

type Source = 'file' | 'paste'

const formats = () =>
  [
    ['Anki', t('import.formatAnkiHint')],
    ['Quizlet', t('import.formatQuizletHint')],
    [t('import.formatGoogle'), t('import.formatGoogleHint')],
    [t('import.formatSheets'), t('import.formatSheetsHint')],
    [t('import.formatAny'), t('import.formatAnyHint')],
  ] as const

export default function ImportDialog({ onClose }: Props) {
  const importWords = useImportWords()
  const [source, setSource] = useState<Source>('file')
  const [pasted, setPasted] = useState('')
  const [parsed, setParsed] = useState<ParseResult | null>(null)
  const [fileName, setFileName] = useState('')
  const [reading, setReading] = useState(false)
  const [swap, setSwap] = useState(false)
  const [fileTags, setFileTags] = useState(true)
  const [autoTags, setAutoTags] = useState(true)
  const [autoDetails, setAutoDetails] = useState(true)
  const [extraTag, setExtraTag] = useState('')
  const [progress, setProgress] = useState<[number, number] | null>(null)
  const [parseError, setParseError] = useState<string | null>(null)

  function show(result: ParseResult) {
    setSwap(false)
    setParsed(result)
    setParseError(result.words.length === 0 ? t('import.noPairs') : null)
  }

  async function onFile(e: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? [])
    if (files.length === 0) return
    setFileName(files.map((f) => f.name).join(', '))
    setParseError(null)
    setReading(true)
    try {
      show(await parseFiles(files))
    } catch (err) {
      setParsed(null)
      setParseError((err as Error).message)
    } finally {
      setReading(false)
    }
  }

  function onPaste() {
    setFileName(t('import.pastedText'))
    try {
      show(parsePasted(pasted))
    } catch (err) {
      setParsed(null)
      setParseError((err as Error).message)
    }
  }

  const words = parsed ? parsed.words.map((w) => (swap ? { ...w, term: w.translation, translation: w.term } : w)) : []
  const hasFileTags = words.some((w) => w.tagNames.length > 0)

  async function run() {
    if (!parsed) return
    const [dict, details] = await Promise.all([autoTags ? loadTopicDictionary() : null, autoDetails ? loadWordDetails() : null])
    importWords.mutate({
      words: words.map((w) => ({
        ...w,
        ...(details ? fillFor(w, details) : null),
        tagNames: [...new Set([...(fileTags ? w.tagNames : []), ...(dict ? suggestTags(w.term, dict) : [])])],
      })),
      extraTag,
      onProgress: (done, total) => setProgress([done, total]),
    })
  }

  const result = importWords.data

  return (
    <div className="dialog-backdrop" onClick={importWords.isPending ? undefined : onClose}>
      <div onClick={(e) => e.stopPropagation()} className="dialog max-w-lg space-y-4">
        <h2 className="text-xl font-light">{t('import.title')}</h2>

        {result ? (
          <>
            <p className="text-good">
              {t('import.added', { n: result.added })}
              {result.skipped > 0 && <span className="text-white/60"> · {t('import.skipped', { n: result.skipped })}</span>}
            </p>
            <div className="flex justify-end">
              <button onClick={onClose} className="btn-primary">
                {t('import.done')}
              </button>
            </div>
          </>
        ) : (
          <>
            <div className="segmented w-full *:flex-1">
              <button onClick={() => setSource('file')} data-on={source === 'file'}>
                {t('import.sourceFile')}
              </button>
              <button onClick={() => setSource('paste')} data-on={source === 'paste'}>
                {t('import.sourcePaste')}
              </button>
            </div>

            {source === 'file' ? (
              <div className="space-y-2">
                <input type="file" multiple accept={ACCEPTED_FILES} onChange={onFile} className="field text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-white/10 file:px-3 file:py-1 file:text-white/80" />
                <details className="text-sm text-white/50">
                  <summary className="cursor-pointer hover:text-white">{t('import.formats')}</summary>
                  <ul className="mt-2 space-y-1">
                    {formats().map(([name, hint]) => (
                      <li key={name}>
                        <span className="text-white/75">{name}</span> — {hint}
                      </li>
                    ))}
                  </ul>
                </details>
              </div>
            ) : (
              <div className="space-y-2">
                <textarea
                  value={pasted}
                  onChange={(e) => setPasted(e.target.value)}
                  rows={6}
                  placeholder={t('import.pastePlaceholder')}
                  className="field resize-y font-mono text-sm"
                />
                <button onClick={onPaste} disabled={!pasted.trim()} className="btn-ghost w-full text-sm">
                  {t('import.recognise')}
                </button>
              </div>
            )}

            {reading && <p className="animate-pulse text-sm text-white/50">{t('import.reading')}</p>}
            {parseError && <p className="text-sm text-bad">{parseError}</p>}

            {parsed && words.length > 0 && (
              <div className="space-y-3">
                <div className="space-y-3 rounded-2xl bg-white/5 p-4 text-sm">
                  <p>
                    <span className="text-white/50">{fileName}</span>
                    {parsed.formats.length > 0 && <span className="text-white/55"> · {parsed.formats.join(', ')}</span>}
                  </p>
                  <p>
                    {tr('import.summary', { rows: parsed.totalRows, n: words.length, b: (s) => <b>{s}</b> })}
                    {parsed.swapped && <span className="text-white/60"> · {t('import.swapped', { lang: studyLang })}</span>}
                  </p>
                  {parsed.merged.length > 0 && (
                    <p className="text-white/50">
                      {t('import.merged', { n: parsed.merged.length, list: parsed.merged.slice(0, 6).join(', ') })}
                      {parsed.merged.length > 6 && '…'}
                    </p>
                  )}
                  <table className="w-full table-fixed text-left">
                    <thead className="text-xs text-white/55">
                      <tr>
                        <th className="pb-1 font-normal">{t('import.columnWord')}</th>
                        <th className="pb-1 font-normal">{t('import.columnTranslation')}</th>
                      </tr>
                    </thead>
                    <tbody className="text-white/80">
                      {words.slice(0, 5).map((w) => (
                        <tr key={w.term} className="border-t border-white/6">
                          <td className="truncate py-1 pr-2">{w.term}</td>
                          <td className="truncate py-1 text-white/55">{w.translation}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  <button onClick={() => setSwap((s) => !s)} className="text-accent hover:underline">
                    {t('import.swap')}
                  </button>
                </div>

                <div className="space-y-2 text-sm">
                  <label className="flex cursor-pointer items-center gap-2">
                    <input type="checkbox" checked={autoTags} onChange={(e) => setAutoTags(e.target.checked)} className="size-4 accent-accent" />
                    {t('import.autoTags')}
                  </label>
                  <label className="flex cursor-pointer items-center gap-2">
                    <input type="checkbox" checked={autoDetails} onChange={(e) => setAutoDetails(e.target.checked)} className="size-4 accent-accent" />
                    {t('import.autoDetails', { lang: studyLang })}
                  </label>
                  {hasFileTags && (
                    <label className="flex cursor-pointer items-center gap-2">
                      <input type="checkbox" checked={fileTags} onChange={(e) => setFileTags(e.target.checked)} className="size-4 accent-accent" />
                      {t('import.fileTags')}
                    </label>
                  )}
                </div>
                <input placeholder={t('import.extraTag')} value={extraTag} onChange={(e) => setExtraTag(e.target.value)} className="field" />
              </div>
            )}

            {importWords.error && <p className="text-sm text-bad">{(importWords.error as Error).message}</p>}
            {importWords.isPending && progress && (
              <p className="text-sm text-white/60">
                {t('import.progress', { done: progress[0], total: progress[1] })}
              </p>
            )}

            <p className="text-xs text-white/55">{t('import.skipNote')}</p>

            <div className="flex justify-end gap-2">
              <button onClick={onClose} className="btn-ghost" disabled={importWords.isPending}>
                {t('import.cancel')}
              </button>
              <button onClick={run} className="btn-primary" disabled={!words.length || importWords.isPending}>
                {importWords.isPending ? t('import.running') : t('import.run', { n: words.length || '' })}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  )
}
