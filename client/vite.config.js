import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import process from 'node:process'
import { offlineWorkerPlugin } from './offlineWorkerPlugin'

const getOrigin = (value, fallback) => {
  try {
    return new URL(value).origin
  } catch {
    return fallback
  }
}

const buildDevCsp = (apiUrl) => {
  const apiOrigin = getOrigin(apiUrl, 'http://localhost:5000')
  const connectSrc = [
    "'self'",
    apiOrigin,
    'ws://localhost:5173',
    'ws://127.0.0.1:5173'
  ]

  return [
    "default-src 'self'",
    "base-uri 'self'",
    "font-src 'self' data:",
    "form-action 'self'",
    "frame-ancestors 'none'",
    "img-src 'self' data: blob:",
    "object-src 'none'",
    "script-src 'self' 'unsafe-inline'",
    "style-src 'self' 'unsafe-inline'",
    `connect-src ${connectSrc.join(' ')}`
  ].join('; ')
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  const csp = buildDevCsp(env.VITE_API_URL || 'http://localhost:5000')
  const securityHeaders = {
    'Content-Security-Policy': csp,
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'strict-origin-when-cross-origin'
  }

  return {
    plugins: [react(), offlineWorkerPlugin()],
    server: {
      port: 5173,
      host: true,        // 👈 allows access from your phone
      headers: securityHeaders,
      proxy: {
        '/api': {
          target: env.VITE_API_URL || 'http://localhost:5000',
          changeOrigin: true,
          secure: false
        }
      }
    },
    preview: {
      headers: securityHeaders
    }
  }
})
