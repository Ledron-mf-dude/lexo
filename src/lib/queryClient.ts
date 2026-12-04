import { QueryClient } from '@tanstack/react-query'
import { subscribe, type Collection } from './store/local'

/**
 * TanStack Query is only the React cache over the local store (lib/store): queries read it and never need the
 * network, and a change in the store refreshes the queries built from that collection.
 */
export const queryClient = new QueryClient({
  defaultOptions: {
    // 'always': reading the device works offline too; the store reports changes, so data is never stale by age.
    queries: { networkMode: 'always', staleTime: Infinity, refetchOnWindowFocus: false, retry: false },
    mutations: { networkMode: 'always' },
  },
})

/** Query keys built from each collection. Words hide their deleted tags and log rows of deleted words. */
// Progress is read for the words of the study language, so a change of words refreshes it too.
// Device results (placement, reading, writing cards) are read through lib/deviceData.ts, not through queries.
const KEYS: Record<Collection, string[]> = {
  words: ['words', 'review_log', 'progress'],
  tags: ['tags', 'words'],
  progress: ['progress'],
  reviews: ['review_log'],
  answers: ['exercise_log'],
  device: [],
}

// Changes of one action (a word and its schedule, an import) are refreshed together.
const pending = new Set<string>()
subscribe(({ collection }) => {
  if (pending.size === 0)
    queueMicrotask(() => {
      for (const key of pending) void queryClient.invalidateQueries({ queryKey: [key] })
      pending.clear()
    })
  for (const key of KEYS[collection]) pending.add(key)
})

if (import.meta.env.DEV) Object.assign(window, { __lexoQueryClient: queryClient })
