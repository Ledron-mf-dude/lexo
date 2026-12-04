import { useQuery } from '@tanstack/react-query'
import type { ReviewRow } from './stats'
import { all, ready, type ReviewRec } from './store/local'
import { liveWordIds } from './store/model'

export const LOG_DAYS = 90

/** Review rows of the last 90 days whose word still exists (a deleted word takes its answers along), newest first. */
async function recentReviews(): Promise<ReviewRec[]> {
  await ready()
  const since = Date.now() - LOG_DAYS * 86_400_000
  const words = liveWordIds()
  return all('reviews')
    .filter((r) => r.at >= since && words.has(r.wordId))
    .sort((a, b) => b.at - a.at || b.u - a.u)
}

export interface Confusion {
  word_id: string
  mode: string
  given: string
}

/** Wrong options picked in the last 90 days. */
async function readConfusions(): Promise<Confusion[]> {
  return (await recentReviews())
    .filter((r) => r.given)
    .slice(0, 2000)
    .map((r) => ({ word_id: r.wordId, mode: r.mode, given: r.given! }))
}

export function useConfusions() {
  return useQuery({ queryKey: ['review_log', 'confusions'], queryFn: readConfusions })
}

/** Word reviews of the last 90 days (enough for every chart on the statistics page). */
export function useReviewLog() {
  return useQuery({
    queryKey: ['review_log'],
    queryFn: async (): Promise<ReviewRow[]> => (await recentReviews()).map((r) => ({ reviewed_at: new Date(r.at).toISOString(), mode: r.mode, correct: r.correct })),
  })
}
