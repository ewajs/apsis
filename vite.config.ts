import { readFileSync } from 'node:fs';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

/** Served from https://ewajs.github.io/apsis/ (ADR 0008), so every asset lives under it. */
const base = '/apsis/';
/** --color-bg in src/ui/styles.css: the splash screen and the browser's bars. */
const background = '#070b14';

const { version } = JSON.parse(readFileSync('package.json', 'utf8')) as { version: string };

export default defineConfig({
  base,
  define: { __APP_VERSION__: JSON.stringify(version) },
  build: {
    // The 3D view's chunk (three.js, ~230 KB gzipped) loads only when someone picks 3D;
    // the page itself stays small. Warn only above that.
    chunkSizeWarningLimit: 900,
  },
  plugins: [
    // Installable and offline (ADR 0007). The precache is the app shell only; data will
    // be cached at runtime, so daily data deploys don't count as app updates. A new
    // version waits until main.ts lets it take over, at a safe moment (ADR 0018).
    VitePWA({
      registerType: 'prompt',
      injectRegister: false,
      includeAssets: ['favicon.svg', 'icon.svg', 'icons/apple-touch-icon.png'],
      manifest: {
        id: base,
        name: 'Apsis',
        short_name: 'Apsis',
        description:
          '¿Dónde están ahora? Las misiones al espacio profundo en un sistema solar 3D. Where are they now? Deep-space missions in a 3D solar system.',
        lang: 'es-AR',
        start_url: base,
        scope: base,
        display: 'standalone',
        background_color: background,
        theme_color: background,
        categories: ['education', 'science'],
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          {
            src: 'icons/maskable-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
      workbox: {
        // A first visit's page comes under the worker once it's installed, as before, so
        // its later requests (the 3D view's code) are answered from the precache.
        clientsClaim: true,
        // The app shell and the planet textures (about 4 MB, ADR 0007).
        // Fonts: only the Latin files (Spanish and English need nothing else).
        globPatterns: [
          '**/*.{js,css,html,svg,png,jpg,webmanifest}',
          '**/*-latin-wght-normal-*.woff2',
        ],
        // Moons' and small bodies' maps: only for close-ups, cached when first seen.
        globIgnores: ['**/textures/bodies/**'],
        // Data is cached as it's used, never precached (ADR 0007, 0011). Archived years
        // never change: once fetched, always from the cache. Everything else in data/
        // shows the cached copy at once and refreshes it in the background.
        runtimeCaching: [
          {
            urlPattern: /\/data\/archive\/.+\.json$/,
            handler: 'CacheFirst',
            options: { cacheName: 'apsis-archive' },
          },
          {
            urlPattern: /\/data\/.+\.json$/,
            handler: 'StaleWhileRevalidate',
            options: { cacheName: 'apsis-data' },
          },
          {
            urlPattern: /\/textures\/bodies\/.+\.jpg$/,
            handler: 'CacheFirst',
            options: { cacheName: 'apsis-bodies' },
          },
          // Quick Look's files (ADR 0014): fetched ahead when a spacecraft's card shows on
          // an iPhone, kept for offline. A few at most, since they run to 11 MB, and
          // from the cache without asking again (they change only with the models), for
          // a month at most, so a model that changed arrives within one.
          {
            urlPattern: /\/models\/ar\/.+\.usdz$/,
            handler: 'CacheFirst',
            options: {
              cacheName: 'apsis-ar',
              expiration: { maxEntries: 6, maxAgeSeconds: 30 * 24 * 3600 },
            },
          },
          // The missions' pictures (ADR 0017): never precached; each kept once seen, for
          // offline. Their names change when the picture does, so the cache never needs
          // asking again; the oldest go past 200 (about 25 MB). The index is small and
          // refreshed in the background.
          {
            urlPattern: /\/gallery\/.+\.webp$/,
            handler: 'CacheFirst',
            options: { cacheName: 'apsis-gallery', expiration: { maxEntries: 200 } },
          },
          {
            urlPattern: /\/gallery\/index\.json$/,
            handler: 'StaleWhileRevalidate',
            options: { cacheName: 'apsis-gallery-index' },
          },
          // Spacecraft models (ADR 0013): a few MB each, so never precached; kept once
          // seen, for offline close-ups, and refreshed in the background.
          {
            urlPattern: /\/models\/.+\.(glb|json)$/,
            handler: 'StaleWhileRevalidate',
            options: { cacheName: 'apsis-models' },
          },
        ],
      },
    }),
  ],
});
