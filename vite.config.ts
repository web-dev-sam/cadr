import { defineConfig } from 'vite'

import tailwindcss from '@tailwindcss/vite'
import vue from '@vitejs/plugin-vue'

export default defineConfig({
  plugins: [vue(), tailwindcss()],
  clearScreen: false,
  // The kernel worker imports the Manifold module and its wasm file; both stay ES modules.
  worker: { format: 'es' },
  optimizeDeps: { exclude: ['manifold-3d'] },
})
