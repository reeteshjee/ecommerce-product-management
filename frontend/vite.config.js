import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => {
  // Load env file based on `mode` in the current working directory.
  const env = loadEnv(mode, process.cwd(), '')
  
  // Extract base URL from VITE_API_BASE_URL or default to localhost:8000
  const apiBaseUrl = env.VITE_API_BASE_URL || 'http://localhost:8000/api'
  const proxyTarget = apiBaseUrl.replace('/api', '') || 'http://localhost:8000'

  return {
    plugins: [react()],
    server: {
      proxy: {
        '/api': {
          target: proxyTarget,
          changeOrigin: true,
          secure: false,
        },
      },
    },
  }
})
