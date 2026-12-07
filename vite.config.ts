import { FileSystemIconLoader } from 'unplugin-icons/loaders'
import icons from 'unplugin-icons/vite'
import { defineConfig } from 'vite'

import tailwindcss from '@tailwindcss/vite'
import vue from '@vitejs/plugin-vue'

export default defineConfig({
  plugins: [
    vue(),
    tailwindcss(),
    // Shapes lucide has no icon for, drawn in its style: `~icons/cadr/<file name>`.
    icons({
      compiler: 'vue3',
      customCollections: { cadr: FileSystemIconLoader('./src/app/icons') },
    }),
  ],
  clearScreen: false,
  // The kernel worker imports the Manifold module and its wasm file; both stay ES modules.
  worker: { format: 'es' },
  optimizeDeps: { exclude: ['manifold-3d'] },
})
