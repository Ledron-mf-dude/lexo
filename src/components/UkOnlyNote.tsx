import { t, uiLang } from '../i18n'

/**
 * Grammar and reading explanations exist only in Ukrainian so far (stage 9 adds others): for a reader of another
 * language, one quiet line saying so above such content. Nothing for a Ukrainian interface.
 */
export default function UkOnlyNote({ className = '' }: { className?: string }) {
  if (uiLang() === 'uk') return null
  return (
    <p lang={uiLang()} className={`text-xs text-white/45 ${className}`}>
      {t('content.ukOnly')}
    </p>
  )
}
