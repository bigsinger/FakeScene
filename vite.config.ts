import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
export default defineConfig({
  base: './',
  plugins: [react()],
  server: { hmr: false },
  optimizeDeps: {
    entries: ['index.html', 'tests/fixtures/engine.html'],
    include: [
      'react',
      'react-dom/client',
      'react/jsx-runtime',
      'react/jsx-dev-runtime',
      'zod',
      'lucide-react',
      'mediabunny',
      'idb',
      'fflate',
      '@noble/hashes/sha2.js',
      '@noble/hashes/utils.js',
    ],
  },
  build: {
    assetsInlineLimit: 4096,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('/mediabunny/')) return 'video'
        },
      },
    },
  },
})
