import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'
import { lexoContent } from './vite/lexoContent.ts'

// GitHub Pages serves the site from /<repo-name>/
const base = process.env.VITE_BASE ?? '/lexo/'

// https://vite.dev/config/
export default defineConfig({
  base,
  // Agents' worktrees in .claude/ are whole copies of the project: without these two lines the dev server scans each
  // copy's index.html for dependencies and watches every file in them.
  optimizeDeps: { entries: ['index.html'] },
  server: { watch: { ignored: ['**/.claude/**'] } },
  build: {
    // The full-text search chunk holds the plain text of every article (~800 kB, ~230 kB gzipped); it loads on the first search query only.
    chunkSizeWarningLimit: 1000,
    rolldownOptions: {
      output: {
        // Libraries change rarely: keeping them in their own chunks means a deploy re-downloads only the app code.
        codeSplitting: {
          groups: [
            { name: 'react', test: /node_modules[\\/](react|react-dom|react-router|scheduler)[\\/]/ },
            { name: 'supabase', test: /node_modules[\\/]@supabase[\\/]/ },
            // Loaded only after sign-in (lib/store/firestore.ts) and kept out of the precache below.
            { name: 'firebase', test: /node_modules[\\/](firebase|@firebase)[\\/]/ },
            { name: 'data', test: /node_modules[\\/](@tanstack|framer-motion|motion-dom|motion-utils)[\\/]/ },
          ],
        },
      },
    },
  },
  plugins: [
    // Grammar articles and exercise banks: a small index in the bundle, each article and bank in its own chunk.
    lexoContent(),
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg', 'apple-touch-icon.png'],
      workbox: {
        // Guests never need Firebase: its chunk is cached when a signed-in user first loads it, not precached for all.
        globIgnores: ['**/firebase-*.js'],
        runtimeCaching: [{ urlPattern: /\/assets\/firebase-[\w-]+\.js$/, handler: 'CacheFirst', options: { cacheName: 'lexo-firebase', expiration: { maxEntries: 4 } } }],
      },
      manifest: {
        name: 'Lexo',
        short_name: 'Lexo',
        description: 'Тренажер слів з інтервальним повторенням',
        lang: 'uk',
        theme_color: '#0A0B0F',
        background_color: '#0A0B0F',
        display: 'standalone',
        start_url: base,
        scope: base,
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: 'icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
          { src: 'favicon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' },
        ],
      },
    }),
  ],
})
