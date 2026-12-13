import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// Base relativa para funcionar en GitHub Pages (proyecto o dominio propio).
export default defineConfig({
  base: './',
  plugins: [react()],
  // JSX con runtime automático también en el pipeline de pruebas (vitest)
  oxc: {
    jsx: {
      runtime: 'automatic',
      importSource: 'react',
    },
  },
  build: {
    outDir: 'dist',
    sourcemap: false,
  },
  preview: {
    host: '0.0.0.0',
    port: 4173,
    // Permite el host de vista previa del entorno (solo desarrollo).
    allowedHosts: true,
  },
  test: {
    environment: 'jsdom',
    globals: true,
    include: ['tests/**/*.test.jsx', 'tests/**/*.test.js'],
    restoreMocks: true,
  },
})
