import { t, uiLang } from '../i18n'
import { nativeLang } from '../lib/native'

/**
 * One quiet line above explanations that are not in the reader's language: an article, a quiz question or a reading
 * text whose translation layer does not exist yet is shown in English, else in Ukrainian (lib/content/layer.ts).
 * `shown` is the language of what is shown (`Article.explain`, `Question.lang`, `TextMeta.explain`; absent: Ukrainian).
 * Nothing when it is the reader's own language.
 */
export default function ExplainNote({ shown, className = '' }: { shown?: string; className?: string }) {
  const lang = shown ?? 'uk'
  if (lang === nativeLang()) return null
  return (
    <p lang={uiLang()} className={`text-xs text-white/45 ${className}`}>
      {lang === 'uk' ? t('content.ukOnly') : t('content.enFallback')}
    </p>
  )
}
