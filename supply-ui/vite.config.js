// vite.config.js
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react()],
  base: '/dashboard/',   // 👈 critical for subdomain deployment
  build: {
    outDir: 'dist',
    sourcemap: false,    // change to true if you want debug maps
    chunkSizeWarningLimit: 1000
  },
  server: {
    port: 5173,
    open: true,          // auto-open in browser on npm run dev
  }
})
