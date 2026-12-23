import crypto from 'crypto'
import fs from 'fs'
import path from 'path'

export const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export function isValidUuid(value) {
  return typeof value === 'string' && UUID_REGEX.test(value)
}

export function generateComplaintNumber(year = new Date().getFullYear()) {
  const token = crypto.randomBytes(3).toString('hex').toUpperCase()
  return `CC-${year}-${token}`
}

export function isClosedStatus(status) {
  return status === 'RESOLVED' || status === 'REJECTED'
}

/**
 * Validates allowed status transitions strictly by role.
 * Officers can NEVER set RESOLVED or REJECTED directly; only Admin verification
 * marks a complaint officially RESOLVED.
 */
export function validateComplaintTransition({
  currentStatus,
  nextStatus,
  role,
  hasResolutionSubmission = false,
}) {
  if (!nextStatus || nextStatus === currentStatus) {
    return { allowed: true }
  }

  if (isClosedStatus(currentStatus)) {
    return {
      allowed: false,
      message: `Complaint is already ${currentStatus.toLowerCase()} and cannot be modified directly.`,
    }
  }

  if (role === 'CITIZEN') {
    return {
      allowed: false,
      message: 'Citizens cannot modify official complaint status.',
    }
  }

  if (role === 'OFFICER') {
    if (nextStatus === 'RESOLVED' || nextStatus === 'REJECTED') {
      return {
        allowed: false,
        message: 'Officers cannot mark a complaint as officially resolved or rejected. Submit a resolution report for administrator verification.',
      }
    }
    if (currentStatus === 'PENDING' && nextStatus === 'IN_PROGRESS') {
      return { allowed: true }
    }
    return {
      allowed: false,
      message: `Invalid officer status transition from ${currentStatus} to ${nextStatus}.`,
    }
  }

  if (role === 'ADMIN') {
    if (nextStatus === 'RESOLVED' && !hasResolutionSubmission) {
      return {
        allowed: false,
        message: 'A resolution report must be submitted and verified before marking a complaint as RESOLVED.',
      }
    }
    const adminAllowed = {
      PENDING: ['IN_PROGRESS', 'REJECTED'],
      IN_PROGRESS: ['PENDING', 'RESOLVED', 'REJECTED'],
    }
    if (adminAllowed[currentStatus]?.includes(nextStatus)) {
      return { allowed: true }
    }
    return {
      allowed: false,
      message: `Invalid status transition from ${currentStatus} to ${nextStatus}.`,
    }
  }

  return { allowed: false, message: 'Unauthorized status change.' }
}

/**
 * Blocks SSRF targets (non-HTTPS schemes, loopback, private RFC1918 ranges, link-local metadata).
 */
export function validateSafeExternalUrl(rawUrl) {
  let parsed
  try {
    parsed = new URL(rawUrl)
  } catch {
    return { ok: false, reason: 'Invalid URL format.' }
  }

  if (parsed.protocol !== 'https:') {
    return { ok: false, reason: 'Only HTTPS external provider URLs are allowed.' }
  }

  const host = parsed.hostname.toLowerCase()
  if (
    host === 'localhost' ||
    host === '0.0.0.0' ||
    host === '::1' ||
    host === '[::1]' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal')
  ) {
    return { ok: false, reason: 'Local or internal hostnames are not permitted.' }
  }

  // IPv4 private/loopback/link-local check
  const ipv4Match = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/)
  if (ipv4Match) {
    const [, a, b] = ipv4Match.map(Number)
    if (
      a === 0 ||
      a === 10 ||
      a === 127 ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 100 && b >= 64 && b <= 127)
    ) {
      return { ok: false, reason: 'Private or metadata IP addresses are not permitted.' }
    }
  }

  return { ok: true, url: parsed.toString().replace(/\/+$/, '') }
}

/**
 * Inspects actual magic bytes of an image buffer rather than trusting MIME/extension headers.
 */
export function detectImageTypeFromBuffer(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 12) return null

  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return { ext: '.jpg', mime: 'image/jpeg' }
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return { ext: '.png', mime: 'image/png' }
  }

  // GIF: GIF87a or GIF89a
  if (
    buffer[0] === 0x47 &&
    buffer[1] === 0x49 &&
    buffer[2] === 0x46 &&
    buffer[3] === 0x38 &&
    (buffer[4] === 0x37 || buffer[4] === 0x39) &&
    buffer[5] === 0x61
  ) {
    return { ext: '.gif', mime: 'image/gif' }
  }

  // WebP: RIFF....WEBP
  if (
    buffer[0] === 0x52 &&
    buffer[1] === 0x49 &&
    buffer[2] === 0x46 &&
    buffer[3] === 0x46 &&
    buffer[8] === 0x57 &&
    buffer[9] === 0x45 &&
    buffer[10] === 0x42 &&
    buffer[11] === 0x50
  ) {
    return { ext: '.webp', mime: 'image/webp' }
  }

  return null
}

export function resolveSafeUploadPath(uploadDir, rawFilename) {
  if (!rawFilename || typeof rawFilename !== 'string') return null
  if (rawFilename.includes('..') || rawFilename.includes('/') || rawFilename.includes('\\') || rawFilename.includes('\0')) {
    return null
  }
  const baseDir = path.resolve(uploadDir)
  const fileName = path.basename(rawFilename)
  const resolved = path.resolve(baseDir, fileName)
  if (!resolved.startsWith(baseDir + path.sep)) {
    return null
  }
  return resolved
}

export function removeFileSafe(filePath) {
  if (!filePath) return
  try {
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath)
    }
  } catch {
    // ignore cleanup error
  }
}

export function sanitizeCsvCell(value) {
  const str = String(value ?? '')
  const trimmedLeading = str.replace(/^[ \t\r\n]+/, '')
  const neutralized = /^[=+\-@\t\r]/.test(str) || /^[=+\-@]/.test(trimmedLeading) ? `'${str}` : str
  return `"${neutralized.replaceAll('"', '""')}"`
}

export function sanitizeUrlForClient(url) {
  if (!url || typeof url !== 'string') return null
  const trimmed = url.trim()
  if (trimmed.startsWith('/uploads/') || trimmed.startsWith('/api/uploads/')) return trimmed
  try {
    const parsed = new URL(trimmed)
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString()
    }
  } catch {
    return null
  }
  return null
}
