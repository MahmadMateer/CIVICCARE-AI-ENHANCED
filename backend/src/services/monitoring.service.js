import fs from 'fs'
import path from 'path'

const MAX_ERRORS = 50
const recentApiErrors = []

export function recordApiError({ statusCode, message, method, path: reqPath }) {
  recentApiErrors.unshift({
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    statusCode: statusCode || 500,
    message: message || 'Internal Server Error',
    method: method || 'UNKNOWN',
    path: reqPath || '/',
    timestamp: new Date().toISOString(),
  })
  if (recentApiErrors.length > MAX_ERRORS) {
    recentApiErrors.length = MAX_ERRORS
  }
}

export function getRecentApiErrors() {
  return recentApiErrors
}

export function getUploadsStorageStats(uploadDir = process.env.UPLOAD_DIR || './uploads') {
  try {
    if (!fs.existsSync(uploadDir)) {
      return { fileCount: 0, totalBytes: 0, totalMB: '0.00' }
    }
    const entries = fs.readdirSync(uploadDir, { withFileTypes: true })
    let fileCount = 0
    let totalBytes = 0
    for (const entry of entries) {
      if (entry.isFile()) {
        const stat = fs.statSync(path.join(uploadDir, entry.name))
        fileCount += 1
        totalBytes += stat.size
      }
    }
    return {
      fileCount,
      totalBytes,
      totalMB: (totalBytes / (1024 * 1024)).toFixed(2),
    }
  } catch {
    return { fileCount: 0, totalBytes: 0, totalMB: '0.00' }
  }
}
