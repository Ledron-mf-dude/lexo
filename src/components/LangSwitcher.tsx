import { useEffect, useRef, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { t } from '../i18n'
import { availableLangs, studyLang, switchLang, type Lang } from '../lib/lang'
import { NATIVE_NAMES, NATIVES, nativeLang, switchNative } from '../lib/native'

/**
 * Where a page goes in another language: the vocabulary pages stay (they show that language's words), a grammar or
 * reading page opens the same section of the other language (an article of one language does not exist in another).
 */
function pathIn(lang: Lang, pathname: string): string {
  const section = pathname.match(/^\/[a-z]{2}\/(grammar|reading)(?=\/|$)/)?.[1]
  return section ? `/${lang}/${section}` : pathname
}

interface Props {
  className?: string
  /** Where the list opens: under the button (header) or beside it (side nav). */
  align?: 'right' | 'left'
}

const item = 'flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2 text-left text-sm transition-colors'
const on = 'bg-white/10 text-accent'
const off = 'text-white/75 hover:bg-white/5 hover:text-white'

/**
 * The study language as a small button with its code («EN») and a globe, opening the list of study languages and
 * below it the languages of the interface, each written in itself (🌐), so a reader who cannot read the current
 * interface finds their own. Choosing one reloads the page (lib/lang.ts `switchLang`, lib/native.ts `switchNative`).
 * With one study language the button still opens the interface list.
 */
export default function LangSwitcher({ className = '', align = 'right' }: Props) {
  const [open, setOpen] = useState(false)
  const { pathname } = useLocation()
  const box = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const close = (e: Event) => {
      if (e instanceof KeyboardEvent ? e.key === 'Escape' : !box.current?.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('pointerdown', close)
    document.addEventListener('keydown', close)
    return () => {
      document.removeEventListener('pointerdown', close)
      document.removeEventListener('keydown', close)
    }
  }, [open])

  return (
    <div ref={box} className={`relative ${className}`}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-haspopup="menu"
        aria-label={t('langSwitcher.label', { name: t('lang.name', { lang: studyLang }) })}
        className="chip px-2.5 py-1 text-xs tracking-wider uppercase"
      >
        <span aria-hidden>🌐 </span>
        {studyLang} <span aria-hidden>▾</span>
      </button>
      {open && (
        <div role="menu" className={`bg-panel absolute top-full z-30 mt-1.5 min-w-40 space-y-0.5 rounded-2xl border border-white/10 p-1.5 shadow-xl ${align === 'right' ? 'right-0' : 'left-0'}`}>
          {availableLangs.length > 1 && (
            <>
              <p className="px-3 pt-1 pb-0.5 text-[0.6875rem] tracking-widest text-white/45 uppercase">{t('langSwitcher.study')}</p>
              {availableLangs.map((l) => (
                <button
                  key={l}
                  type="button"
                  role="menuitemradio"
                  aria-checked={l === studyLang}
                  onClick={() => (l === studyLang ? setOpen(false) : switchLang(l, pathIn(l, pathname)))}
                  className={`${item} ${l === studyLang ? on : off}`}
                >
                  {t('lang.name', { lang: l })}
                  <span className="text-xs text-white/50 uppercase">{l}</span>
                </button>
              ))}
              <div className="my-1 border-t border-white/10" />
            </>
          )}
          <p className="px-3 pt-1 pb-0.5 text-[0.6875rem] tracking-widest text-white/45 uppercase">
            <span aria-hidden>🌐 </span>
            {t('langSwitcher.interface')}
          </p>
          {NATIVES.map((l) => (
            <button
              key={l}
              type="button"
              role="menuitemradio"
              aria-checked={l === nativeLang()}
              lang={l}
              onClick={() => (l === nativeLang() ? setOpen(false) : switchNative(l))}
              className={`${item} ${l === nativeLang() ? on : off}`}
            >
              {NATIVE_NAMES[l]}
              <span className="text-xs text-white/50 uppercase">{l}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
