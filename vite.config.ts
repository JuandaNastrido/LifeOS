import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

const srcPath = decodeURIComponent(new URL('./src', import.meta.url).pathname).replace(/^\/([A-Za-z]:\/)/, '$1')

export default defineConfig({
  resolve: { alias: { '@': srcPath } },
  plugins: [react(), tailwindcss()],
  test: {
    environment: 'jsdom',
    setupFiles: './src/test/setup.ts',
    clearMocks: true,
    coverage: {
      provider: 'v8',
      include: ['src/domain/planning/**/*.ts', 'src/domain/finance/**/*.ts'],
      thresholds: { branches: 90, 'src/domain/finance/**/*.ts': { branches: 100 } },
    },
    exclude: ['e2e/**', 'node_modules/**', 'dist/**', '.git/**', 'coverage/**', 'playwright-report/**', 'test-results/**'],
  },
})
