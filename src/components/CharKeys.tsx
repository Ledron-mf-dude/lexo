import { useEffect, useState, type RefObject } from 'react'
import { t } from '../i18n'
import { langConfig, studyLang } from '../lib/lang'

type Field = HTMLInputElement | HTMLTextAreaElement

const isField = (el: Element | null): el is Field => el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement

/** The study-language field typed in last (fields mark themselves with `lang={studyLang}`). */
let lastField: Field | null = null

if (typeof document !== 'undefined' && langConfig.chars.length > 0)
  document.addEventListener('focusin', (e) => {
    const el = e.target as Element | null
    if (isField(el) && el.lang === studyLang) lastField = el
  })

/** Puts `text` at the cursor of a React-controlled field, as typing would. */
function insert(el: Field, text: string) {
  const start = el.selectionStart ?? el.value.length
  const end = el.selectionEnd ?? start
  const value = el.value.slice(0, start) + text + el.value.slice(end)
  if (document.activeElement !== el) el.focus({ preventScroll: true })
  // React tracks the value through the native setter; an `input` event then reaches its onChange.
  Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), 'value')?.set?.call(el, value)
  el.dispatchEvent(new Event('input', { bubbles: true }))
  // The handler may have moved on to another field (the letter gaps do): the cursor is set only if it stayed here.
  if (document.activeElement === el && el.value === value) {
    const at = start + text.length
    el.setSelectionRange(at, at)
  }
}

const upper = (ch: string) => (ch.toUpperCase().length === 1 ? ch.toUpperCase() : ch)

export interface CharBarProps {
  /** The field to type into when no study-language field has the focus (a ref, or a function asked at the key press). */
  target?: RefObject<Field | null> | (() => Field | null)
  className?: string
}

/**
 * The letters of the study language that a Ukrainian or English keyboard lacks (lib/lang.ts `chars`: ä ö ü ß,
 * á é í ó ú ñ ü ¿ ¡), as a row of keys above a field. A key types into the focused study-language field without taking
 * the focus (the mouse-down is cancelled), so the phone keyboard stays open and nothing scrolls. Nothing for English.
 */
export default function CharKeys({ target, className = '' }: CharBarProps) {
  const [caps, setCaps] = useState(false)
  const chars = langConfig.chars
  const hasCaps = chars.some((ch) => upper(ch) !== ch)

  // A field that left the page is not typed into.
  useEffect(() => () => void (lastField && !lastField.isConnected && (lastField = null)), [])

  if (chars.length === 0) return null

  function press(ch: string) {
    const active = document.activeElement
    const el = isField(active) && active.lang === studyLang ? active : lastField?.isConnected ? lastField : ((typeof target === 'function' ? target() : target?.current) ?? null)
    if (!el || el.disabled || el.readOnly) return
    insert(el, caps ? upper(ch) : ch)
  }

  const key = 'chip min-w-9 justify-center px-2.5 py-1 text-base'
  return (
    <div role="toolbar" aria-label={t('charKeys.label')} className={`chip-row ${className}`} onMouseDown={(e) => e.preventDefault()}>
      {chars.map((ch) => (
        <button key={ch} type="button" tabIndex={-1} onClick={() => press(ch)} className={key} aria-label={t('charKeys.type', { ch: caps ? upper(ch) : ch })}>
          {caps ? upper(ch) : ch}
        </button>
      ))}
      {hasCaps && (
        <button type="button" tabIndex={-1} onClick={() => setCaps((c) => !c)} data-on={caps} aria-pressed={caps} className={key} aria-label={t('charKeys.caps')}>
          ⇧
        </button>
      )}
    </div>
  )
}
