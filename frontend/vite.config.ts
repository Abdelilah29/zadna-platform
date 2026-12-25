import path from 'node:path';
import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: [
        'icons/App-icon-and-standalone-brand-symbol.jpeg',
        'icons/Horizontal-logo-variation-for-ZADNA.jpeg',
      ],
      manifest: {
        id: '/delivery',
        name: 'ZADNA | زادنا — Livraisons',
        short_name: 'ZADNA',
        description: 'Application de livraison ZADNA pour les produits locaux algériens.',
        lang: 'fr',
        dir: 'ltr',
        start_url: '/delivery',
        scope: '/',
        display: 'standalone',
        orientation: 'portrait-primary',
        background_color: '#F7F4E9',
        theme_color: '#354F32',
        icons: [
          {
            src: '/icons/App-icon-and-standalone-brand-symbol.jpeg',
            sizes: '1024x1024',
            type: 'image/jpeg',
            purpose: 'any maskable',
          },
        ],
      },
    }),
  ],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  server: {
    port: 5173,
    host: true,
  },
  preview: {
    port: 4173,
    host: true,
  },
  test: {
    globals: true,
    environment: 'jsdom',
    setupFiles: ['./tests/setup.ts'],
    include: ['tests/**/*.test.{ts,tsx}'],
  },
});
