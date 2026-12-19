import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['unam-favicon.png', 'unam-favicon.ico', 'icons/*.png', 'brand/*.png'],
      manifest: {
        name: 'UNAM TeXForge — LaTeX Studio',
        short_name: 'UNAM TeXForge',
        description: 'The University of Namibia LaTeX studio: TeX Live 2026 in your browser, projects synced to the cloud.',
        theme_color: '#ffffff',
        background_color: '#ffffff',
        display: 'standalone',
        display_override: ['window-controls-overlay', 'standalone'],
        start_url: '/',
        scope: '/',
        categories: ['productivity', 'education', 'utilities'],
        icons: [
          { src: '/icons/unam-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icons/unam-512.png', sizes: '512x512', type: 'image/png' },
          { src: '/icons/unam-512-maskable.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        maximumFileSizeToCacheInBytes: 8 * 1024 * 1024,
        globPatterns: ['**/*.{js,css,html,svg,png,woff2,mjs}'],
        navigateFallbackDenylist: [/^\/api\//, /^\/__\//],
      },
    }),
  ],
  build: { target: 'es2022', chunkSizeWarningLimit: 2000 },
  server: { port: 5173 },
});
