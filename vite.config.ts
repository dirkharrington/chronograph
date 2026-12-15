import { readFileSync } from 'node:fs';
import { defineConfig, type Plugin } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';
import { resolveBase } from './config/base.ts';
import { resolveE2eTls } from './config/e2eTls.ts';

const base = resolveBase(process.env);
// CI's WebKit run only (design 10.1): preview options never reach `vite build`, so dist/ is the same either way.
const tls = resolveE2eTls(process.env);

// Design section 8. No 'unsafe-inline', no 'unsafe-eval'. frame-ancestors can't be set from a meta tag and GitHub Pages
// can't send headers; the F20b frame guard covers framing (design 8.1).
const CSP = [
  "default-src 'none'",
  "script-src 'self'",
  "style-src 'self'",
  "img-src 'self'",
  "font-src 'self'",
  "connect-src 'self'",
  "worker-src 'self'",
  "manifest-src 'self'",
  "base-uri 'none'",
  "form-action 'none'",
  "object-src 'none'",
  'upgrade-insecure-requests',
].join('; ');

/** Production build only: Vite dev needs inline styles for HMR. */
function cspMeta(): Plugin {
  return {
    name: 'chronograph-csp-meta',
    apply: 'build',
    transformIndexHtml: {
      order: 'post',
      handler: () => [
        {
          tag: 'meta',
          attrs: { 'http-equiv': 'Content-Security-Policy', content: CSP },
          injectTo: 'head-prepend',
        },
      ],
    },
  };
}

export default defineConfig({
  base,
  build: { sourcemap: false, assetsInlineLimit: 0 },
  server: { port: 5173 },
  preview: {
    port: 4173,
    ...(tls === null
      ? {}
      : { https: { cert: readFileSync(tls.certFile), key: readFileSync(tls.keyFile) } }),
  },
  plugins: [
    cspMeta(),
    VitePWA({
      strategies: 'generateSW',
      registerType: 'prompt',
      injectRegister: false,
      scope: base,
      includeManifestIcons: false, // the glob already precaches the icons once
      manifest: {
        name: 'Chronograph',
        short_name: 'Chronograph',
        description: 'A timer for the desktop and the phone that keeps working offline.',
        display: 'standalone',
        id: base,
        start_url: base,
        scope: base,
        theme_color: '#f4f5f0',
        background_color: '#f4f5f0',
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          {
            src: 'icons/icon-maskable.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{html,js,css,webp,mp3,woff2,svg,png,ico,webmanifest}'],
        globIgnores: ['manifest.webmanifest'], // the plugin adds the manifest itself; precache each URL once
        navigateFallback: 'index.html',
        cleanupOutdatedCaches: true,
        maximumFileSizeToCacheInBytes: 600_000,
        // No runtimeCaching: nothing is fetched from another origin.
      },
    }),
  ],
});
