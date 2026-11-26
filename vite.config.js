import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'


export default defineConfig(({ mode }) => {
  // eslint-disable-next-line no-undef
  const env = loadEnv(mode, process.cwd(), '')
  return {
    plugins: [react(), tailwindcss()],
    base: env.VITE_BASE_PATH || '/Portafolio-Juan/',
    build: {
      // El chunk del juego incluye el WASM de Rapier (~2 MB) y solo se carga en modo juego
      chunkSizeWarningLimit: 4000,
    },
  }
})
