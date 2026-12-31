import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [react()],
  // Listen on the local network so a phone on the same Wi-Fi can open the game.
  server: { host: true },
  preview: { host: true },
  build: { chunkSizeWarningLimit: 6000 },
})
