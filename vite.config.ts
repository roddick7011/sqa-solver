import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  server: {
    host: true,
    port: 5173,
    proxy: {
      // 本機開發時，OpenCode Go 端點（無 CORS）經 Vite proxy 轉發
      '/api/ai/opencode': {
        target: 'https://opencode.ai',
        changeOrigin: true,
        rewrite: (path: string) => path.replace(/^\/api\/ai\/opencode/, ''),
      },
    },
    headers: {
      'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate',
      'Pragma': 'no-cache',
      'Expires': '0',
    },
  },
})
