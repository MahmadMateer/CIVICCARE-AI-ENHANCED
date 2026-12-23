import 'dotenv/config'
import express from 'express'
import helmet from 'helmet'
import cors from 'cors'
import { errorHandler } from './middleware/error.middleware.js'
import { apiRateLimiter } from './middleware/rateLimit.middleware.js'
import { isDatabaseConfigured } from './config/db.js'
import authRoutes from './routes/auth.routes.js'
import citizenRoutes from './routes/citizens.routes.js'
import officerRoutes from './routes/officers.routes.js'
import adminRoutes from './routes/admin.routes.js'
import departmentRoutes from './routes/departments.routes.js'
import complaintRoutes from './routes/complaints.routes.js'
import assignmentRoutes from './routes/assignments.routes.js'
import notificationRoutes from './routes/notifications.routes.js'
import settingsRoutes from './routes/settings.routes.js'
import aiRoutes from './routes/ai.routes.js'
import feedbackRoutes from './routes/feedback.routes.js'
import systemRoutes from './routes/system.routes.js'
import publicRoutes from './routes/public.routes.js'
import mediaRoutes from './routes/media.routes.js'

function parseAllowedOrigins() {
  return (process.env.CORS_ORIGIN || '')
    .split(',')
    .map((o) => o.trim())
    .filter((o) => Boolean(o) && o !== '*')
}

export function applySecurityMiddleware(targetApp) {
  targetApp.set('trust proxy', 1)

  targetApp.use(
    helmet({
      // Disabled so Vite dev client preamble and preview iframe continue working cleanly
      contentSecurityPolicy: false,
      frameguard: false,
      crossOriginEmbedderPolicy: false,
      crossOriginResourcePolicy: { policy: 'cross-origin' },
      referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
    })
  )

  const allowedOrigins = parseAllowedOrigins()
  targetApp.use((req, res, next) => {
    const requestHost = req.get('host')
    const sameOriginHost = requestHost ? `${req.protocol}://${requestHost}` : null

    return cors({
      origin: (origin, callback) => {
        if (!origin) return callback(null, true)
        if (sameOriginHost && origin === sameOriginHost) return callback(null, true)
        if (allowedOrigins.includes(origin)) return callback(null, true)
        // Permit local development loopback origins when not in production
        if (
          process.env.NODE_ENV !== 'production' &&
          /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin)
        ) {
          return callback(null, true)
        }
        return callback(new Error('Origin is not allowed by CORS'))
      },
      credentials: true,
    })(req, res, next)
  })

  targetApp.use(express.json({ limit: '2mb' }))
  targetApp.use(express.urlencoded({ extended: true, limit: '2mb' }))
}

export function mountApiRoutes(targetApp) {
  targetApp.use('/api', apiRateLimiter)

  targetApp.get('/health', (req, res) => {
    res.json({
      status: 'ok',
      service: 'civiccare-backend',
      databaseConfigured: isDatabaseConfigured(),
      time: new Date().toISOString(),
    })
  })

  targetApp.get('/api/health', (req, res) => {
    res.json({
      status: 'ok',
      service: 'civiccare-backend',
      databaseConfigured: isDatabaseConfigured(),
      time: new Date().toISOString(),
    })
  })

  targetApp.use('/api/auth', authRoutes)
  targetApp.use('/api/citizens', citizenRoutes)
  targetApp.use('/api/officers', officerRoutes)
  targetApp.use('/api/admin', adminRoutes)
  targetApp.use('/api/departments', departmentRoutes)
  targetApp.use('/api/complaints', complaintRoutes)
  targetApp.use('/api/assignments', assignmentRoutes)
  targetApp.use('/api/notifications', notificationRoutes)
  targetApp.use('/api/settings', settingsRoutes)
  targetApp.use('/api/ai', aiRoutes)
  targetApp.use('/api/feedback', feedbackRoutes)
  targetApp.use('/api/system', systemRoutes)
  targetApp.use('/api/public', publicRoutes)

  // Authorized media serving (replaces unrestricted express.static on /uploads)
  targetApp.use('/uploads', mediaRoutes)
  targetApp.use('/api/uploads', mediaRoutes)

  targetApp.use('/api', (req, res) => {
    res.status(404).json({ success: false, message: 'API route not found' })
  })
}

export { errorHandler }

const app = express()
applySecurityMiddleware(app)
mountApiRoutes(app)
app.use((req, res) => {
  res.status(404).json({ success: false, message: 'Route not found' })
})
app.use(errorHandler)

export default app
