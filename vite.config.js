import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { fileURLToPath, URL } from 'node:url'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  // '/' locally and on Vercel; '/finance-dashboard/' on GitHub Pages (set by the deploy workflow)
  base: process.env.BASE_PATH || '/',
  plugins: [react(), tailwindcss()],
  resolve: {
    // Lets us write imports like '@/components/Sidebar' instead of '../../components/Sidebar'
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  build: {
    // The first download holds what every page needs: React, the router and Supabase
    // (about 160 kB once compressed). Each page and the charts load separately when opened.
    chunkSizeWarningLimit: 600,
  },
})
