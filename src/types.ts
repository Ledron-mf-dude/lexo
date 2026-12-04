export interface Word {
  id: string
  /** Language of the word; 'en' until other languages arrive. */
  lang: string
  term: string
  translation: string
  definition: string | null
  example: string | null
  audio_url: string | null
  /** Transcription and part of speech, from Wiktionary. */
  ipa: string | null
  pos: string | null
  /** Personal hint or association. */
  note: string | null
  /** German and Spanish nouns: the article that marks the gender (`der`, `la`) and the plural form (`Tische`). */
  article?: string | null
  plural?: string | null
  created_at: string
}

export interface Tag {
  id: string
  name: string
  color: string | null
}

export interface Progress {
  id: string
  word_id: string
  ease_factor: number
  interval_days: number
  repetitions: number
  due_at: string
  last_reviewed: string | null
  error_count: number
  /** Left out of practice until then. */
  suspended_until?: string | null
  /** Recall (translation -> word) schedule; recall_due_at is null until recall is first practised. */
  recall_ease_factor?: number
  recall_interval_days?: number
  recall_repetitions?: number
  recall_due_at?: string | null
  recall_last_reviewed?: string | null
}

export type PracticeMode =
  | 'flashcard'
  | 'translation'
  | 'typing'
  | 'scramble'
  | 'definition'
  | 'choice'
  | 'gaps'
  | 'cloze'
  | 'speed'
  | 'match'
  | 'listen'
  | 'speak'
  | 'passage'
  | 'dictation'
  | 'gender'
