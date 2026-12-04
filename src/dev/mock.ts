import { BUILT_IN } from '../lib/tagTaxonomy'
import { all, clearAll, flush, put, ready } from '../lib/store/local'
import { freshProgress } from '../lib/store/model'
import { installLegacyMock } from './legacyMock'

// Local-only preview data: open http://localhost:5173/lexo/?mock=1 in `npm run dev`. Never active in production builds.
// The store then works on its own IndexedDB database (`lexo-mock`, see lib/store/local.ts), so a real dictionary
// on this device is never touched. It is filled once and keeps changes across reloads; `__lexoMockReset()` refills it.
if (import.meta.env.DEV && new URLSearchParams(location.search).has('mock')) {
  // The old Supabase project of «Перенести дані зі старого акаунта», faked.
  installLegacyMock()
  const DAY = 86_400_000
  const base = [
    ['get up', 'вставати', 'to rise from bed', 'I usually get up at seven o’clock in the morning.'],
    ['look forward to', 'з нетерпінням чекати', 'to be excited about something in the future', 'I am looking forward to meeting you next week.'],
    ['carry out', 'виконувати', 'to do and complete a task', 'The team will carry out the experiment tomorrow.'],
    ['come across', 'натрапити', 'to find or meet by chance', 'I came across an old photo in the drawer.'],
    ['deal with', 'мати справу з', 'to take action about a problem', 'She knows how to deal with difficult customers.'],
    ['give up', 'здаватися', 'to stop trying', 'Never give up on your dreams, whatever happens.'],
    ['ubiquitous', 'всюдисущий', 'present everywhere at the same time', 'Smartphones have become ubiquitous in modern life.'],
    ['reluctant', 'неохочий', 'unwilling and hesitant', 'He was reluctant to share the details with the whole team.'],
    ['thoroughly', 'ретельно', 'completely and with great attention to detail', 'Please check the document thoroughly before sending it.'],
    ['concern', 'занепокоєння', 'a feeling of worry', 'There is growing concern about the rising costs.'],
  ]

  function seed() {
    const now = Date.now()
    const tags = [
      { id: 't1', name: 'phrasal verbs', color: '#7c9bff' },
      { id: 't2', name: 'work', color: '#5eead4' },
      { id: 't3', name: 'unit 12', color: '#fbbf24' },
    ]
    const builtIn = Object.values(BUILT_IN).map((t, i) => ({ id: `b${i}`, name: t.name, color: t.color }))
    put('tags', [...tags, ...builtIn])

    const words = Array.from({ length: 60 }, (_, i) => {
      const b = base[i % base.length]
      const n = i >= base.length ? ` ${Math.floor(i / base.length) + 1}` : ''
      return {
        id: `w${i}`,
        lang: 'en',
        term: b[0] + n,
        translation: b[1],
        definition: b[2],
        example: b[3],
        audio_url: null,
        ipa: null,
        pos: null,
        note: null,
        created: now - i * 3600_000,
        // One personal tag plus one or two built-in topic tags, so the tag picker has groups to show.
        tagIds: [tags[i % 3].id, builtIn[i % builtIn.length].id, ...(i % 3 === 0 ? [builtIn[(i * 7) % builtIn.length].id] : [])],
      }
    })
    put('words', words)

    put(
      'progress',
      words.map((w, i) => ({
        ...freshProgress(w.id),
        interval_days: i % 4 === 0 ? 0 : (i % 5) * 6,
        repetitions: i % 4 === 0 ? 0 : i % 5,
        due_at: new Date(now + ((i % 7) - 2) * DAY).toISOString(),
        last_reviewed: i % 4 === 0 ? null : new Date(now - DAY).toISOString(),
        error_count: i % 9 === 0 ? 3 : 0,
      })),
    )

    const modes = ['choice', 'typing', 'flashcard', 'scramble']
    put(
      'reviews',
      Array.from({ length: 400 }, (_, i) => ({
        id: `r${i}`,
        wordId: words[i % words.length].id,
        mode: modes[i % 4],
        correct: i % 5 !== 0,
        at: now - Math.floor(i / 8) * DAY - (i % 8) * 600_000,
      })),
    )
  }

  // A second "device" (`&device=b`, for testing sync with `&cloud=…`) starts empty, as a new device would.
  const secondDevice = new URLSearchParams(location.search).has('device')
  void ready().then(() => {
    if (!secondDevice && all('words').length === 0 && all('tags').length === 0) seed()
  })

  Object.assign(window, {
    /** Drops the mock data (and whatever was changed in it) and generates it again. */
    __lexoMockReset: async () => {
      await clearAll()
      seed()
      await flush()
    },
  })
}
