import { QueryClientProvider } from '@tanstack/react-query'
import { Suspense } from 'react'
import { HashRouter, Navigate, Route, Routes } from 'react-router-dom'
import ErrorBoundary from './components/ErrorBoundary'
import { LangRoute, OldContentLink } from './components/LangRoute'
import Layout from './components/Layout'
import { AuthProvider } from './lib/auth'
import { lazyPage } from './lib/lazyPage'
import { queryClient } from './lib/queryClient'
import { t } from './i18n'
import Account from './pages/Account'
import Practice from './pages/Practice'
import Tags from './pages/Tags'
import Words from './pages/Words'

// Grammar articles are bundled as text; load that chunk only when the section is opened.
const Grammar = lazyPage(() => import('./pages/Grammar'))
const GrammarArticle = lazyPage(() => import('./pages/GrammarArticle'))
const ExerciseQuiz = lazyPage(() => import('./pages/ExerciseQuiz'))
const MixedQuiz = lazyPage(() => import('./pages/ExerciseQuiz').then((m) => ({ default: m.MixedQuiz })))
const Stats = lazyPage(() => import('./pages/Stats'))
const Placement = lazyPage(() => import('./pages/Placement'))
const Writing = lazyPage(() => import('./pages/Writing'))
const Reading = lazyPage(() => import('./pages/Reading'))
const ReadingText = lazyPage(() => import('./pages/ReadingText'))
const LegacyImport = lazyPage(() => import('./pages/LegacyImport'))

// Shown while a lazily loaded section (grammar, statistics) downloads.
function Loading() {
  return <p className="animate-pulse text-white/55">{t('app.loading')}</p>
}
const loading = <Loading />

// HashRouter: GitHub Pages has no server-side fallback for deep links.
export default function App() {
  return (
    <ErrorBoundary>
    {/* No sign-in needed: user data lives on the device (lib/store), and queries read it from there. */}
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <HashRouter>
          <Routes>
            <Route element={<Layout />}>
              <Route index element={<Navigate to="/practice" replace />} />
              <Route path="practice" element={<Practice />} />
              <Route path="words" element={<Words />} />
              <Route path="account" element={<Account />} />
              <Route path="account/import" element={<Suspense fallback={loading}><LegacyImport /></Suspense>} />
              <Route path="tags" element={<Tags />} />
              <Route path="stats" element={<Suspense fallback={loading}><Stats /></Suspense>} />
              {/* Content pages carry their language: /en/grammar/<slug>, /de/reading/<slug>. Vocabulary pages above use
                  the study language of lib/lang.ts. Static routes stay before the parametric ones. */}
              <Route path=":lang" element={<LangRoute />}>
                <Route path="grammar" element={<Suspense fallback={loading}><Grammar /></Suspense>} />
                <Route path="grammar/practice" element={<Suspense fallback={loading}><MixedQuiz /></Suspense>} />
                <Route path="grammar/placement" element={<Suspense fallback={loading}><Placement /></Suspense>} />
                <Route path="grammar/writing" element={<Suspense fallback={loading}><Writing /></Suspense>} />
                <Route path="grammar/:slug" element={<Suspense fallback={loading}><GrammarArticle /></Suspense>} />
                <Route path="grammar/:slug/exercises" element={<Suspense fallback={loading}><ExerciseQuiz /></Suspense>} />
                <Route path="reading" element={<Suspense fallback={loading}><Reading /></Suspense>} />
                <Route path="reading/:slug" element={<Suspense fallback={loading}><ReadingText /></Suspense>} />
              </Route>
              {/* Addresses from before languages (bookmarks, the installed app): the same page under the language. */}
              <Route path="grammar/*" element={<OldContentLink />} />
              <Route path="reading/*" element={<OldContentLink />} />
              <Route path="*" element={<Navigate to="/practice" replace />} />
            </Route>
          </Routes>
        </HashRouter>
      </AuthProvider>
    </QueryClientProvider>
    </ErrorBoundary>
  )
}
