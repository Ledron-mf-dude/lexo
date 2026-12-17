import { tr } from '../i18n/react'
import { studyLang } from '../lib/lang'
import { useVoiceMissing } from '../lib/speech'

/** Says plainly that the device has no voice for the study language, instead of reading it with an English voice. */
export default function NoVoiceNote() {
  if (!useVoiceMissing()) return null
  return (
    <p className="glass rounded-2xl p-4 text-sm text-white/65">
      {tr('noVoice.text', { lang: studyLang, warn: (s) => <span className="text-warn">{s}</span> })}
    </p>
  )
}
