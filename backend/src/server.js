import { connectDatabase, disconnectDatabase } from './config/db.js'
import app from './app.js'

const PORT = process.env.PORT || 5000

const server = app.listen(PORT, () => {
  console.log(`[Server] CIVICCARE Backend running on port ${PORT}`)
  console.log(`[Server] Environment: ${process.env.NODE_ENV || 'development'}`)
  connectDatabase()
})

async function shutdown(signal) {
  console.log(`[Server] ${signal} received, shutting down gracefully...`)
  server.close(async () => {
    await disconnectDatabase().catch(() => {})
    process.exit(0)
  })
  setTimeout(() => process.exit(1), 10000).unref()
}

process.on('SIGINT', () => shutdown('SIGINT'))
process.on('SIGTERM', () => shutdown('SIGTERM'))

process.on('unhandledRejection', (err) => {
  console.error('[Server] Unhandled Rejection:', err?.message || err)
  server.close(() => process.exit(1))
})

process.on('uncaughtException', (err) => {
  console.error('[Server] Uncaught Exception:', err?.message || err)
  process.exit(1)
})

export default server
