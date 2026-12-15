import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  base: '/life-quest/', // GitHub Pages serves the site under /<repo>/
  plugins: [react()],
})
