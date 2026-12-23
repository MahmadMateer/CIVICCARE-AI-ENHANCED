import 'dotenv/config'
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import express from 'express'
import {
  applySecurityMiddleware,
  mountApiRoutes,
  errorHandler,
} from './backend/src/app.js'
import {
  isDatabaseConfigured,
  connectDatabase,
  disconnectDatabase,
} from './backend/src/config/db.js'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)
const isProd = process.env.NODE_ENV === 'production'
const PORT = parseInt(process.env.PORT || '3000', 10)
const HOST = '0.0.0.0'

async function startServer() {
  const app = express()
  applySecurityMiddleware(app)
  mountApiRoutes(app)

  if (isProd) {
    const distDir = path.resolve(__dirname, 'dist')
    app.use(express.static(distDir))
    app.use((req, res, next) => {
      if (req.method !== 'GET' || req.path.startsWith('/api') || req.path.startsWith('/uploads')) {
        return next()
      }
      const indexHtml = path.join(distDir, 'index.html')
      if (fs.existsSync(indexHtml)) {
        return res.sendFile(indexHtml)
      }
      return res.status(404).json({ success: false, message: 'Frontend build not found' })
    })
  } else {
    const { createServer: createViteServer } = await import('vite')
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        host: HOST,
        port: PORT,
        allowedHosts: true,
      },
      appType: 'spa',
    })
    app.use(vite.middlewares)
  }

  app.use((req, res) => {
    res.status(404).json({ success: false, message: 'Route not found' })
  })
  app.use(errorHandler)

  if (isDatabaseConfigured()) {
    try {
      await connectDatabase()
      console.log('[CIVICCARE] PostgreSQL connected via Prisma.')
    } catch (err) {
      console.warn('[CIVICCARE] Database connection unavailable at startup:', err.message)
    }
  } else {
    console.warn('[CIVICCARE] DATABASE_URL is not configured. API routes requiring PostgreSQL will return HTTP 503.')
  }

  const server = app.listen(PORT, HOST, () => {
    console.log(`[CIVICCARE] Server running on http://${HOST}:${PORT} (${isProd ? 'production' : 'development'})`)
  })

  const shutdown = async (signal) => {
    console.log(`[CIVICCARE] Received ${signal}, shutting down gracefully...`)
    server.close(async () => {
      await disconnectDatabase()
      process.exit(0)
    })
  }

  process.on('SIGINT', () => shutdown('SIGINT'))
  process.on('SIGTERM', () => shutdown('SIGTERM'))
}

startServer().catch((err) => {
  console.error('[CIVICCARE] Fatal startup error:', err)
  process.exit(1)
})
