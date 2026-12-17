import { t, type MessageKey } from '../i18n'
import type { Progress } from '../types'
import { activity, dayKey, streak, type ReviewRow } from './stats'

/** A goal with tiers: the value only grows, and each tier is an achievement once reached. */
export interface Track {
  id: string
  title: string
  /** What the value counts, without the number: «днів поспіль з повтореннями». */
  hint: string
  /** The same for one tier, with its number (the tier's tooltip). */
  tierHint: (n: number) => string
  value: number
  tiers: number[]
}

export interface AchievementInput {
  wordCount: number
  progress: Progress[]
  log: ReviewRow[]
  topicsStarted: number
  topicsMastered: number
}

/** The longest run of consecutive days with a review inside the log. */
export function longestStreak(log: ReviewRow[]): number {
  const days = [...new Set(log.map((r) => dayKey(new Date(r.reviewed_at))))].sort()
  let best = 0
  let run = 0
  let prev: Date | null = null
  for (const key of days) {
    const [y, m, d] = key.split('-').map(Number)
    const date = new Date(y, m - 1, d)
    run = prev && Math.round((date.getTime() - prev.getTime()) / 86_400_000) === 1 ? run + 1 : 1
    best = Math.max(best, run)
    prev = date
  }
  return best
}

export function tracks({ wordCount, progress, log, topicsStarted, topicsMastered }: AchievementInput): Track[] {
  const mature = progress.filter((p) => p.interval_days >= 21).length
  const days = activity(log, 90)
  const bestDay = Math.max(0, ...days.map((d) => d.total))
  const perfectDays = days.filter((d) => d.total >= 20 && d.correct === d.total).length
  const bestStreak = Math.max(streak(log), longestStreak(log))
  const track = (id: string, key: string, value: number, tiers: number[]): Track => ({
    id,
    title: t(`achievements.${key}.title` as MessageKey),
    hint: t(`achievements.${key}.hint` as MessageKey),
    tierHint: (n) => t(`achievements.${key}.tier` as MessageKey, { n }),
    value,
    tiers,
  })
  return [
    track('streak', 'streak', bestStreak, [3, 7, 14, 30, 60]),
    track('dictionary', 'dictionary', wordCount, [50, 100, 250, 500, 1000]),
    track('mature', 'mature', mature, [10, 50, 100, 250, 500]),
    track('marathon', 'marathon', bestDay, [25, 50, 100, 200]),
    track('perfect', 'perfect', perfectDays, [1, 3, 7, 14]),
    track('grammar-started', 'grammarStarted', topicsStarted, [1, 5, 15, 30, 60]),
    track('grammar-mastered', 'grammarMastered', topicsMastered, [1, 3, 10, 25]),
  ]
}

export const unlocked = (t: Track) => t.tiers.filter((n) => t.value >= n).length
