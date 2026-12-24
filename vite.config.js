import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'
import path from 'path'

// ── Security headers ──────────────────────────────────────────────────────────
// Aplicados tanto no servidor de dev quanto injetados via vercel.json em prod.
const securityHeaders = [
  // Impede carregamento em iframe (clickjacking)
  { key: 'X-Frame-Options', value: 'DENY' },
  // Bloqueia sniffing de MIME type
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  // Força HTTPS por 1 ano (apenas em prod)
  { key: 'Strict-Transport-Security', value: 'max-age=31536000; includeSubDomains' },
  // Controla informações de referrer
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  // Desabilita funcionalidades desnecessárias do browser
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(self), payment=()' },
  // Content Security Policy
  // - default-src 'self': bloqueia tudo por padrão
  // - connect-src: permite chamadas ao Supabase e OpenWeather API
  // - style-src 'unsafe-inline' + fonts.googleapis: Tailwind + Google Fonts CSS
  // - font-src + fonts.gstatic: arquivos de fonte do Google
  // - worker-src + manifest-src: necessários para PWA (service worker + manifest)
  // - img-src data: blob:: para imagens geradas localmente (gráficos, PDF) e ícones
  {
    key: 'Content-Security-Policy',
    value: [
      "default-src 'self'",
      "script-src 'self' 'unsafe-inline' 'unsafe-eval'",
      "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
      "connect-src 'self' https://*.supabase.co wss://*.supabase.co https://api.open-meteo.com https://geocoding-api.open-meteo.com https://fonts.googleapis.com https://tile.openstreetmap.org https://*.tile.openstreetmap.org https://server.arcgisonline.com https://clarity.maptiles.arcgis.com https://wayback.maptiles.arcgis.com",
      "img-src 'self' data: blob: https://*.supabase.co https://tile.openstreetmap.org https://*.tile.openstreetmap.org https://server.arcgisonline.com https://clarity.maptiles.arcgis.com https://wayback.maptiles.arcgis.com",
      "font-src 'self' https://fonts.gstatic.com data:",
      "worker-src 'self' blob:",
      "manifest-src 'self'",
      "frame-ancestors 'none'",
      "base-uri 'self'",
      "form-action 'self'",
    ].join('; '),
  },
]

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    // ── PWA: instalável no celular, manifest + service worker auto-update ────
    VitePWA({
      registerType: 'autoUpdate',
      injectRegister: 'auto',
      // O manifest físico (public/manifest.webmanifest) já existe e é referenciado
      // pelo index.html. Aqui pedimos ao plugin para NÃO sobrescrever esse arquivo;
      // ele apenas gera o service worker.
      manifest: false,
      includeAssets: [
        'manifest.webmanifest',
        'icons/*.png',
      ],
      workbox: {
        // Garante que o novo SW assuma controle imediatamente sem esperar
        // o usuário fechar todas as abas — essencial para forçar atualização
        // de versões quebradas que estejam em cache.
        clientsClaim: true,
        skipWaiting: true,
        // Permite navegação SPA estando offline (fallback para index.html)
        navigateFallback: '/index.html',
        // Ignora rotas internas do Supabase / API externas — não devem ser cacheadas
        navigateFallbackDenylist: [/^\/api/, /^\/auth/, /\.[a-z0-9]+$/i],
        // Cache de runtime para APIs externas (Open-Meteo)
        runtimeCaching: [
          {
            urlPattern: ({ url }) => url.origin === 'https://api.open-meteo.com',
            handler: 'StaleWhileRevalidate',
            options: {
              cacheName: 'open-meteo-cache',
              expiration: { maxEntries: 50, maxAgeSeconds: 60 * 60 }, // 1h
            },
          },
          {
            urlPattern: ({ url }) => url.origin === 'https://geocoding-api.open-meteo.com',
            handler: 'StaleWhileRevalidate',
            options: {
              cacheName: 'geocoding-cache',
              expiration: { maxEntries: 50, maxAgeSeconds: 60 * 60 * 24 * 7 }, // 7d
            },
          },
          {
            // Tiles do mapa dos talhões (satélite Esri + OpenStreetMap).
            // CacheFirst: no campo o sinal é fraco — reaproveitar o tile já baixado
            // faz o mapa abrir instantaneamente e funcionar em áreas sem cobertura.
            urlPattern: ({ url }) =>
              url.origin === 'https://server.arcgisonline.com' ||
              url.hostname.endsWith('.maptiles.arcgis.com') ||
              url.hostname.endsWith('tile.openstreetmap.org'),
            handler: 'CacheFirst',
            options: {
              cacheName: 'map-tiles',
              expiration: { maxEntries: 600, maxAgeSeconds: 60 * 60 * 24 * 30 }, // 30d
              cacheableResponse: { statuses: [0, 200] },
            },
          },
          {
            urlPattern: ({ url }) => url.origin === 'https://fonts.googleapis.com',
            handler: 'StaleWhileRevalidate',
            options: { cacheName: 'google-fonts-stylesheets' },
          },
          {
            urlPattern: ({ url }) => url.origin === 'https://fonts.gstatic.com',
            handler: 'CacheFirst',
            options: {
              cacheName: 'google-fonts-webfonts',
              expiration: { maxEntries: 30, maxAgeSeconds: 60 * 60 * 24 * 365 }, // 1y
              cacheableResponse: { statuses: [0, 200] },
            },
          },
        ],
        // Limite de tamanho de arquivo para pré-cache (default 2 MB).
        // O bundle gerado é ~2 MB minificado — elevamos para 4 MB para incluí-lo.
        maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
      },
      devOptions: {
        // Habilita o SW também em `vite dev` para teste local
        enabled: false,
      },
    }),
  ],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  build: {
    rollupOptions: {
      output: {
        // Separa bibliotecas pesadas em chunks próprios. Elas mudam raramente,
        // então ficam em cache do browser entre deploys, e saem do bundle
        // principal — que cai de ~2,2 MB para um tamanho bem menor.
        manualChunks: {
          'react-vendor': ['react', 'react-dom'],
          'animation':    ['framer-motion'],
          'charts':       ['recharts'],
          'pdf':          ['jspdf'],
          'supabase':     ['@supabase/supabase-js'],
          // Mapa em chunk próprio: só quem abre o mapa baixa, e atualizações do
          // app não invalidam esse cache (importa em conexão fraca no campo).
          'map':          ['leaflet'],
        },
      },
    },
  },
  server: {
    headers: Object.fromEntries(securityHeaders.map(h => [h.key, h.value])),
  },
})
