import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'
import { viteSingleFile } from 'vite-plugin-singlefile'

// `npm run build:demo` menghasilkan satu berkas HTML yang bisa dibuka tanpa server.
const demo = !!process.env.VITE_OFFLINE

export default defineConfig({
  define: { __VERSI__: JSON.stringify((process.env.RENDER_GIT_COMMIT ?? process.env.GITHUB_SHA ?? 'lokal').slice(0, 7)) },
  base: demo ? './' : '/',
  build: { outDir: demo ? 'dist/demo' : 'dist/web', emptyOutDir: true, chunkSizeWarningLimit: 900, /* Dibaca src/server/errors.ts untuk menemukan baris kode yang rusak; tidak ikut ke APK. */ sourcemap: demo || process.env.VITE_SERVER_URL ? false : 'hidden' },
  server: { proxy: { '/api': 'http://localhost:8787', '/auth': 'http://localhost:8787', '/ws': { target: 'ws://localhost:8787', ws: true } } },
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate', injectRegister: false, disable: demo,
      includeAssets: ['icon-192.png'],
      manifest: {
        name: 'ChessOne', short_name: 'ChessOne', lang: 'id', description: 'Main catur online dan offline bareng Jaka.',
        start_url: '/', display: 'standalone', background_color: '#0f1012', theme_color: '#0f1012', categories: ['games'],
        icons: [
          { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: '/icon-maskable.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      // Tanpa kedua pengaturan ini, versi baru baru dipakai setelah semua tab ditutup. Pemuatan ulangnya diatur src/client/fresh.ts.
      workbox: { importScripts: ['/notif.js'], skipWaiting: true, clientsClaim: true, globPatterns: ['**/*.{js,css,html,png,webp,woff2,bin}'], runtimeCaching: [{ urlPattern: /\/assets\/(lobi|tanding)-[^/]*\.mp3$/, handler: 'CacheFirst', options: { cacheName: 'musik', expiration: { maxEntries: 2 } } }, { urlPattern: /\/assets\/(jaka|rara)\.[^/]*\.mp3$/, handler: 'CacheFirst', options: { cacheName: 'suara', expiration: { maxEntries: 120 } } }], navigateFallbackDenylist: [/^\/api\//, /^\/auth\//, /^\/ws/, /^\/healthz/, /^\/(privasi|syarat|hapus-akun|privacy|terms|delete-account)\/?$/] },
    }),
    ...(demo ? [viteSingleFile()] : []),
  ],
})
