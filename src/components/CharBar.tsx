import { Suspense } from 'react'
import { langConfig } from '../lib/lang'
import { lazyPage } from '../lib/lazyPage'
import type { CharBarProps } from './CharKeys'

// The keys are a chunk of their own: English, which has no extra letters, never loads them.
const CharKeys = langConfig.chars.length > 0 ? lazyPage(() => import('./CharKeys')) : null

/** The row of the study language's extra letters above a field (CharKeys.tsx); nothing for English. */
export default function CharBar(props: CharBarProps) {
  if (!CharKeys) return null
  return (
    <Suspense fallback={null}>
      <CharKeys {...props} />
    </Suspense>
  )
}
