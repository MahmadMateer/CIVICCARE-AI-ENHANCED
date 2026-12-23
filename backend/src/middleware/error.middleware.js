import { recordApiError } from '../services/monitoring.service.js'
import { cleanupRequestFiles } from './upload.middleware.js'

export function errorHandler(err, req, res, _next) {
  // Always clean up temporary uploaded files when a request fails
  cleanupRequestFiles(req)

  let statusCode = err.statusCode || 500
  let message = err.message || 'Internal Server Error'

  // Translate common Prisma error codes cleanly without exposing internals
  if (err.code === 'P2002') {
    statusCode = 409
    message = 'A record with this unique value already exists.'
  } else if (err.code === 'P2025') {
    statusCode = 404
    message = 'Requested record was not found.'
  } else if (
    err.code === 'DB_UNAVAILABLE' ||
    err.name === 'PrismaClientInitializationError' ||
    ['P1001', 'P1002', 'P1003', 'P1012', 'P1017'].includes(err.code)
  ) {
    statusCode = 503
    message = 'Database service is currently unavailable. Verify PostgreSQL connection settings.'
  } else if (statusCode >= 500 && process.env.NODE_ENV === 'production') {
    message = 'An unexpected server error occurred. Please try again later.'
  }

  const status = err.status || (statusCode >= 500 ? 'error' : 'fail')

  if (statusCode >= 400) {
    recordApiError({
      statusCode,
      message,
      method: req.method,
      path: req.originalUrl || req.url,
    })
  }

  if (process.env.NODE_ENV === 'development') {
    console.error('[Error]', req.method, req.originalUrl, err.message)
  }

  res.status(statusCode).json({
    success: false,
    status,
    message,
    ...(process.env.NODE_ENV === 'development' && statusCode >= 500 && { stack: err.stack }),
  })
}
