import { defineConfig } from 'vite';

export default defineConfig({
  optimizeDeps: {
    exclude: ['@ionic/core/loader']
  },
  server: {
    watch: {
      ignored: [
        '**/sync-api/bin/**',
        '**/sync-api/obj/**',
        '**/android/**',
        '**/dist/**'
      ]
    }
  }
});
