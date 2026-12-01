import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// NOTE: the scoring engine lives in packages/scoring (outside this app's
// root). Vite needs fs.allow to import it. In production the browser only
// talks to our Cloudflare Worker (/api/radar) — it never calls CoinGecko.
export default defineConfig({
  plugins: [react()],
  server: {
    fs: {
      allow: ['..', '../../..'],
    },
  },
})
