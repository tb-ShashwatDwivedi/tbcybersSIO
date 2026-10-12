import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { readFileSync } from 'fs'
import { resolve } from 'path'
import { devServerSecurityHeaders, DEV_CSP_MICROFRONTEND } from '../shared-lib/src/securityHttpHeaders.js'

// Read config.json to get the shared library URL
const configPath = resolve(__dirname, 'public/config.json')
const config = JSON.parse(readFileSync(configPath, 'utf8'))
const sharedLibUrl = config.TB_CYBERSIO_PLATFORM_SHARED_URL

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    cors: true,
    headers: {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, PATCH, OPTIONS",
      "Access-Control-Allow-Headers": "X-Requested-With, content-type, Authorization",
      ...devServerSecurityHeaders(DEV_CSP_MICROFRONTEND),
    }
  },
  resolve: {
    alias: {
      // Map the shared library import to the actual URL from config.json
      '@tb/cybersio-platform-shared': sharedLibUrl
    }
  },
  define: {
    // Mock the shared library imports for standalone development
    'process.env.NODE_ENV': '"development"'
  },
  // css: {
  //   postcss: './postcss.config.cjs'
  // }
})
