import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'
import legacySite from './tools/legacySite.ts'

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const environment = loadEnv(mode, process.cwd(), 'VITE_')
  const backendTarget = environment.VITE_BACKEND_PROXY_TARGET || 'http://localhost:18473'

  return {
    plugins: [react(), legacySite()],
    server: {
      proxy: {
        '/api': {
          target: backendTarget,
          changeOrigin: true,
        },
      },
    },
  }
})
