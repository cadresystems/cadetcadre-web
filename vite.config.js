/* global process */
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { sentryVitePlugin } from '@sentry/vite-plugin'

// Source maps go to Sentry (readable stack traces) only when the build has
// SENTRY_AUTH_TOKEN, SENTRY_ORG and SENTRY_PROJECT (see docs/MONITORING.md).
// They're uploaded, then deleted from dist/, so they're never served publicly.
const uploadSourceMaps = !!(process.env.SENTRY_AUTH_TOKEN && process.env.SENTRY_ORG && process.env.SENTRY_PROJECT)

export default defineConfig({
  plugins: [
    react(),
    uploadSourceMaps && sentryVitePlugin({
      org: process.env.SENTRY_ORG,
      project: process.env.SENTRY_PROJECT,
      authToken: process.env.SENTRY_AUTH_TOKEN,
      release: process.env.VITE_RELEASE ? { name: process.env.VITE_RELEASE } : undefined,
      sourcemaps: { filesToDeleteAfterUpload: ['./dist/**/*.map'] },
      telemetry: false,
    }),
  ].filter(Boolean),
  build: {
    sourcemap: uploadSourceMaps ? 'hidden' : false,
    rollupOptions: {
      output: {
        // Split large, slow-changing vendor libraries into their own chunks
        // (separate from the app code and from each other) so a deploy that
        // only touches app code doesn't invalidate the browser's cached copy
        // of React/Supabase/Framer Motion, and so no single chunk balloons
        // past the 500kB warning threshold.
        manualChunks(id) {
          if (!id.includes('node_modules')) return;
          if (id.includes('@supabase')) return 'vendor-supabase';
          if (id.includes('framer-motion')) return 'vendor-motion';
          if (id.includes('@sentry')) return 'vendor-sentry';
          if (id.includes('react-router') || id.includes('/react/') || id.includes('/react-dom/')) return 'vendor-react';
        },
      },
    },
  },
})
