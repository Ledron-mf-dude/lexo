import { useMemo, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { TAG_COLORS, useTagActions, useTags, useWords } from '../lib/queries'
import type { Tag } from '../types'
import { canonicalTag, groupLabel, groupTags, tagLabel } from '../lib/tagTaxonomy'
import { compareText, t } from '../i18n'
import { tr } from '../i18n/react'
import AutoTagDialog from '../components/AutoTagDialog'
import { useTitle } from '../lib/useTitle'

type Sort = 'name' | 'count'

export default function Tags() {
  useTitle(t('tags.title'))
  const navigate = useNavigate()
  const tags = useTags()
  const words = useWords()
  const actions = useTagActions()

  const [newName, setNewName] = useState('')
  const [sort, setSort] = useState<Sort>('name')
  const [editing, setEditing] = useState<string | null>(null) // tag id being renamed
  const [draft, setDraft] = useState('')
  const [merging, setMerging] = useState<Tag | null>(null)
  const [open, setOpen] = useState<string | null>(null) // tag id whose colour and extra actions are shown
  const [autoTagging, setAutoTagging] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const counts = useMemo(() => {
    const map = new Map<string, number>()
    for (const w of words.data ?? []) for (const id of w.tagIds) map.set(id, (map.get(id) ?? 0) + 1)
    return map
  }, [words.data])

  const rows = useMemo(() => {
    const list = [...(tags.data ?? [])]
    return sort === 'name' ? list : list.sort((a, b) => (counts.get(b.id) ?? 0) - (counts.get(a.id) ?? 0) || compareText(tagLabel(a.name), tagLabel(b.name)))
  }, [tags.data, counts, sort])

  const unused = rows.filter((t) => (counts.get(t.id) ?? 0) === 0)

  // Every action reports failures (e.g. a name that already exists) in one place.
  const run = (p: Promise<unknown>, after?: () => void) =>
    p.then(() => {
      setError(null)
      after?.()
    }, (e: Error) => setError(e.message))

  function add(e: FormEvent) {
    e.preventDefault()
    if (newName.trim()) run(actions.create.mutateAsync(newName), () => setNewName(''))
  }

  function saveRename(tag: Tag) {
    if (draft.trim() && canonicalTag(draft) !== tag.name) run(actions.rename.mutateAsync({ id: tag.id, name: draft }), () => setEditing(null))
    else setEditing(null)
  }

  function remove(tag: Tag) {
    const n = counts.get(tag.id) ?? 0
    const name = tagLabel(tag.name)
    const text = n > 0 ? t('tags.deleteConfirmUsed', { name, n }) : t('tags.deleteConfirm', { name })
    if (window.confirm(text)) run(actions.remove.mutateAsync([tag.id]))
  }

  function removeUnused() {
    if (window.confirm(t('tags.deleteUnusedConfirm', { n: unused.length }))) run(actions.remove.mutateAsync(unused.map((t) => t.id)))
  }

  function practice(tag: Tag) {
    const ids = (words.data ?? []).filter((w) => w.tagIds.includes(tag.id)).map((w) => w.id)
    navigate('/practice', { state: { wordIds: ids, title: t('tags.practiceTitle', { name: tagLabel(tag.name) }) } })
  }

  if (tags.isLoading || words.isLoading) return <p className="text-white/50">{t('app.loading')}</p>
  const loadError = (tags.error ?? words.error) as Error | null
  if (loadError) return <p className="text-bad">{loadError.message}</p>

  return (
    <section className="space-y-5">
      <Link to="/words" className="-mb-2 inline-block text-sm text-accent hover:underline">
        {t('tags.back')}
      </Link>
      <div className="flex items-baseline justify-between gap-3">
        <h1 className="text-2xl font-light tracking-tight sm:text-3xl">
          {t('tags.title')} <span className="text-lg text-white/55">{rows.length}</span>
        </h1>
        <div className="segmented">
          {(['name', 'count'] as const).map((s) => (
            <button key={s} onClick={() => setSort(s)} data-on={sort === s}>
              {s === 'name' ? t('tags.sortName') : t('tags.sortCount')}
            </button>
          ))}
        </div>
      </div>

      {(words.data?.length ?? 0) > 0 && (
        <div className="glass flex flex-wrap items-center justify-between gap-3 rounded-2xl p-4">
          <div className="min-w-0 flex-1">
            <p className="font-medium">{t('tags.autoTitle')}</p>
            <p className="text-sm text-white/60">{t('tags.autoText')}</p>
          </div>
          <button onClick={() => setAutoTagging(true)} className="btn-primary w-full sm:w-auto">
            {t('tags.autoButton')}
          </button>
        </div>
      )}

      <form onSubmit={add} className="flex max-w-xl gap-2">
        <input value={newName} onChange={(e) => setNewName(e.target.value)} placeholder={t('tags.newPlaceholder')} className="field" />
        <button disabled={!newName.trim()} className="btn-primary shrink-0">
          {t('tags.add')}
        </button>
      </form>

      {error && <p className="text-sm text-bad">{error}</p>}

      {unused.length > 0 && (
        <p className="text-sm text-white/60">
          {tr('tags.unused', {
            n: unused.length,
            link: (s) => (
              <button onClick={removeUnused} className="text-accent hover:underline">
                {s}
              </button>
            ),
          })}
        </p>
      )}

      {rows.length === 0 && <p className="glass rounded-3xl p-8 text-center text-white/50">{t('tags.empty')}</p>}

      {groupTags(rows).map(({ group, tags: groupRows }) => (
      <section key={group} className="space-y-2">
      <h2 className="text-xs tracking-widest text-white/55 uppercase">
        {groupLabel(group)} <span className="text-white/50">{groupRows.length}</span>
      </h2>
      <ul className="card-list card-list-wide">
        {(sort === 'name' ? groupRows : [...groupRows].sort((a, b) => (counts.get(b.id) ?? 0) - (counts.get(a.id) ?? 0))).map((tag) => {
          const n = counts.get(tag.id) ?? 0
          const expanded = open === tag.id
          return (
            <li key={tag.id} className={expanded ? 'bg-white/4' : ''}>
              <div className="flex items-center gap-2 py-1.5 pr-1.5 pl-3">
                <span className="size-2.5 shrink-0 rounded-full" style={{ background: tag.color ?? '#94a3b8' }} aria-hidden />
                {editing === tag.id ? (
                  <form
                    className="flex min-w-0 flex-1 gap-2"
                    onSubmit={(e) => {
                      e.preventDefault()
                      saveRename(tag)
                    }}
                  >
                    <input autoFocus value={draft} onChange={(e) => setDraft(e.target.value)} onKeyDown={(e) => e.key === 'Escape' && setEditing(null)} className="field py-1.5" />
                    <button className="btn-primary py-1.5">{t('tags.save')}</button>
                  </form>
                ) : (
                  <>
                    <button
                      onClick={() => n > 0 && navigate('/words', { state: { tagId: tag.id } })}
                      title={n > 0 ? t('tags.showWords') : undefined}
                      className="min-w-0 flex-1 truncate py-1 text-left hover:text-accent"
                    >
                      {tagLabel(tag.name)}
                    </button>
                    <span className="shrink-0 text-xs text-white/55 tabular-nums">{t('tags.wordCount', { n })}</span>
                  </>
                )}
                {n > 0 && editing !== tag.id && (
                  <button onClick={() => practice(tag)} aria-label={t('tags.practiceLabel', { name: tagLabel(tag.name) })} className="grid h-8 min-w-8 shrink-0 place-items-center rounded-lg px-2 text-sm text-accent hover:bg-accent/10 pointer-coarse:h-10 pointer-coarse:min-w-10">
                    <span className="hidden sm:inline">{t('tags.practice')}</span>
                    <span className="sm:hidden" aria-hidden>
                      ▶
                    </span>
                  </button>
                )}
                <button
                  onClick={() => setOpen(expanded ? null : tag.id)}
                  aria-expanded={expanded}
                  aria-label={t('tags.actions', { name: tagLabel(tag.name) })}
                  className="grid size-8 shrink-0 place-items-center rounded-lg text-white/60 hover:bg-white/8 hover:text-white pointer-coarse:size-10"
                >
                  ⋯
                </button>
              </div>

              {expanded && (
                <div className="flex flex-wrap items-center gap-x-4 gap-y-2 px-3 pb-3">
                  <span className="flex flex-wrap gap-1.5" role="group" aria-label={t('tags.colour')}>
                    {TAG_COLORS.map((c) => (
                      <button
                        key={c}
                        aria-label={t('tags.colourValue', { colour: c })}
                        aria-pressed={tag.color === c}
                        onClick={() => run(actions.recolor.mutateAsync({ id: tag.id, color: c }))}
                        className={`size-6 rounded-full border-2 transition-transform hover:scale-110 ${tag.color === c ? 'border-white' : 'border-transparent'}`}
                        style={{ background: c }}
                      />
                    ))}
                  </span>
                  <span className="flex flex-wrap gap-1 text-sm text-white/55 *:rounded-lg *:px-2.5 *:py-1">
                    <button
                      onClick={() => {
                        setEditing(tag.id)
                        setDraft(tagLabel(tag.name))
                      }}
                      className="hover:bg-white/8 hover:text-white"
                    >
                      {t('tags.rename')}
                    </button>
                    {rows.length > 1 && (
                      <button onClick={() => setMerging(tag)} className="hover:bg-white/8 hover:text-white">
                        {t('tags.mergeWith')}
                      </button>
                    )}
                    <button onClick={() => remove(tag)} className="hover:bg-bad/10 hover:text-bad">
                      {t('tags.delete')}
                    </button>
                  </span>
                </div>
              )}
            </li>
          )
        })}
      </ul>
      </section>
      ))}

      {autoTagging && <AutoTagDialog words={words.data ?? []} tags={tags.data ?? []} onClose={() => setAutoTagging(false)} />}

      {merging && (
        <div className="dialog-backdrop" onClick={() => setMerging(null)}>
          <div onClick={(e) => e.stopPropagation()} className="dialog max-w-sm space-y-4">
            <h2 className="text-xl font-light">{t('tags.mergeTitle', { name: tagLabel(merging.name) })}</h2>
            <p className="text-sm text-white/50">{t('tags.mergeText', { name: tagLabel(merging.name) })}</p>
            <div className="max-h-64 space-y-1 overflow-y-auto">
              {rows
                .filter((t) => t.id !== merging.id)
                .map((t) => (
                  <button
                    key={t.id}
                    onClick={() => run(actions.merge.mutateAsync({ from: merging.id, into: t.id }), () => setMerging(null))}
                    className="flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left hover:bg-white/10"
                  >
                    <span className="size-3 rounded-full" style={{ background: t.color ?? '#94a3b8' }} aria-hidden />
                    <span className="flex-1 truncate">{tagLabel(t.name)}</span>
                    <span className="text-sm text-white/55">{counts.get(t.id) ?? 0}</span>
                  </button>
                ))}
            </div>
            <button onClick={() => setMerging(null)} className="btn-ghost w-full">
              {t('tags.cancel')}
            </button>
          </div>
        </div>
      )}
    </section>
  )
}
