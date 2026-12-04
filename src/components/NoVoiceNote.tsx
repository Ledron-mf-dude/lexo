import { langConfig } from '../lib/lang'
import { useVoiceMissing } from '../lib/speech'

/** Says plainly that the device has no voice for the study language, instead of reading it with an English voice. */
export default function NoVoiceNote() {
  if (!useVoiceMissing()) return null
  return (
    <p className="glass rounded-2xl p-4 text-sm text-white/65">
      <span className="text-warn">На цьому пристрої немає {langConfig.forms.gen} голосу.</span> Слова з записом вимови з Wiktionary звучать, решта — ні, тому
      «Аудіювання» й «Диктант речень» поки сховані. Голос можна додати в налаштуваннях системи (мова й мовлення, синтез мовлення) і перезавантажити сторінку.
    </p>
  )
}
