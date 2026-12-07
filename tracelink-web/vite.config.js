import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
// Tailwind CSS v4 is the styling engine (Final Paper 3 and SRS 2.3 tech stack).
export default defineConfig({
  plugins: [react(), tailwindcss()],
})
