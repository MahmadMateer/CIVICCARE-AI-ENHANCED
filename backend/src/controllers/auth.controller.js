import { AppError } from '../utils/appError.js'
import { asyncHandler } from '../utils/asyncHandler.js'
import {
  generateAccessToken,
  generateRefreshToken,
  verifyRefreshToken,
} from '../utils/token.js'
import { db } from '../config/db.js'
import { logAudit } from '../services/audit.service.js'
import bcrypt from 'bcryptjs'
import crypto from 'crypto'

function parseCookies(cookieHeader = '') {
  return cookieHeader
    .split(';')
    .map((part) => part.trim())
    .filter(Boolean)
    .reduce((acc, part) => {
      const idx = part.indexOf('=')
      if (idx > 0) {
        acc[part.slice(0, idx).trim()] = decodeURIComponent(part.slice(idx + 1).trim())
      }
      return acc
    }, {})
}

function isHttpsRequest(req) {
  const proto = String(req.headers['x-forwarded-proto'] || req.protocol || '').toLowerCase()
  return req.secure || proto.includes('https')
}

function setRefreshCookie(req, res, refreshToken, maxAgeMs) {
  const secure = isHttpsRequest(req)
  const parts = [
    `cc_refresh=${encodeURIComponent(refreshToken)}`,
    'HttpOnly',
    'Path=/api/auth',
    `Max-Age=${Math.floor(maxAgeMs / 1000)}`,
    secure ? 'SameSite=None' : 'SameSite=Lax',
  ]
  if (secure) {
    parts.push('Secure', 'Partitioned')
  }
  res.append('Set-Cookie', parts.join('; '))
}

function clearRefreshCookie(req, res) {
  const secure = isHttpsRequest(req)
  const parts = [
    'cc_refresh=',
    'HttpOnly',
    'Path=/api/auth',
    'Max-Age=0',
    secure ? 'SameSite=None' : 'SameSite=Lax',
  ]
  if (secure) {
    parts.push('Secure', 'Partitioned')
  }
  res.append('Set-Cookie', parts.join('; '))
}

function validateCookieCsrf(req) {
  const origin = req.headers.origin
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim()
  if (origin && host) {
    try {
      const originHost = new URL(origin).host
      if (originHost === host) return true
    } catch {
      return false
    }
  }
  return req.headers['x-requested-with'] === 'CIVICCARE'
}

async function getSecurityPolicy() {
  const keys = ['max_login_attempts', 'lockout_duration_ms', 'session_timeout_ms', 'password_min_length']
  const rows = await db.systemSettings.findMany({ where: { key: { in: keys } } }).catch(() => [])
  const map = Object.fromEntries(rows.map((r) => [r.key, r.value]))
  return {
    maxLoginAttempts: parseInt(map.max_login_attempts || process.env.MAX_LOGIN_ATTEMPTS || '5', 10),
    lockoutDurationMs: parseInt(map.lockout_duration_ms || process.env.LOCKOUT_DURATION_MS || '900000', 10),
    sessionTimeoutMs: parseInt(map.session_timeout_ms || process.env.SESSION_TIMEOUT_MS || String(30 * 24 * 60 * 60 * 1000), 10),
    passwordMinLength: Math.max(8, parseInt(map.password_min_length || '8', 10)),
  }
}

async function createUserSession({ user, req, sessionTimeoutMs }) {
  const sessionId = crypto.randomUUID()
  const accessToken = generateAccessToken({
    userId: user.id,
    email: user.email,
    role: user.role,
    sessionId,
  })
  const refreshToken = generateRefreshToken({ userId: user.id, sessionId })

  await db.session.create({
    data: {
      id: sessionId,
      userId: user.id,
      token: refreshToken,
      expiresAt: new Date(Date.now() + sessionTimeoutMs),
      ipAddress: req.ip,
      userAgent: req.get('User-Agent'),
    },
  })

  return { sessionId, accessToken, refreshToken }
}

export const register = asyncHandler(async (req, res, next) => {
  const { name, email, password, phone } = req.body
  const policy = await getSecurityPolicy()

  if (password.length < policy.passwordMinLength) {
    return next(new AppError(`Password must be at least ${policy.passwordMinLength} characters.`, 400))
  }

  const existing = await db.user.findUnique({ where: { email } })
  if (existing) {
    return next(new AppError('An account with this email already exists.', 409))
  }

  const passwordHash = await bcrypt.hash(password, 10)

  // Public registration always creates CITIZEN accounts; wrap profile setup in a transaction.
  const user = await db.$transaction(async (tx) => {
    const created = await tx.user.create({
      data: { email: email.toLowerCase(), passwordHash, name, phone: phone || null, role: 'CITIZEN' },
    })
    await tx.userSettings.create({ data: { userId: created.id } })
    await tx.citizenProfile.create({ data: { userId: created.id } })
    return created
  })

  await logAudit({
    userId: user.id, action: 'USER_REGISTER', entity: 'User', entityId: user.id,
    details: { role: 'CITIZEN' }, ipAddress: req.ip, userAgent: req.get('User-Agent'),
  })

  const { accessToken, refreshToken } = await createUserSession({
    user,
    req,
    sessionTimeoutMs: policy.sessionTimeoutMs,
  })

  res.status(201).json({
    success: true,
    message: 'Account created successfully',
    data: {
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        phone: user.phone,
        avatar: user.avatar,
      },
      accessToken,
      refreshToken,
    },
  })
})

export const login = asyncHandler(async (req, res, next) => {
  const { email, identifier, password, expectedRole } = req.body
  const lookup = (email || identifier || '').trim()
  const policy = await getSecurityPolicy()

  let user = null
  if (lookup.includes('@')) {
    user = await db.user.findUnique({
      where: { email: lookup },
      include: {
        officerProfile: { include: { department: true } },
        citizenProfile: true,
        adminProfile: true,
        settings: true,
      },
    })
  } else {
    const officer = await db.officerProfile.findUnique({
      where: { employeeId: lookup },
      include: {
        user: {
          include: {
            officerProfile: { include: { department: true } },
            citizenProfile: true,
            adminProfile: true,
            settings: true,
          },
        },
      },
    })
    user = officer?.user || null
  }

  if (!user) {
    // Perform dummy comparison to reduce timing-based account enumeration
    await bcrypt.compare(password, '$2a$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy')
    return next(new AppError('Invalid email or password.', 401))
  }

  if (user.lockedUntil && user.lockedUntil > new Date()) {
    const minsLeft = Math.ceil((user.lockedUntil.getTime() - Date.now()) / 60000)
    return next(new AppError(`Account temporarily locked due to failed logins. Try again in ${minsLeft} minute(s).`, 423))
  }

  const isValid = await bcrypt.compare(password, user.passwordHash)
  if (!isValid) {
    const nextAttempts = (user.failedLoginAttempts || 0) + 1
    const shouldLock = nextAttempts >= policy.maxLoginAttempts
    await db.user.update({
      where: { id: user.id },
      data: {
        failedLoginAttempts: shouldLock ? 0 : nextAttempts,
        lockedUntil: shouldLock ? new Date(Date.now() + policy.lockoutDurationMs) : null,
      },
    })
    return next(new AppError('Invalid email or password.', 401))
  }

  if (!user.isActive || (user.role === 'OFFICER' && user.officerProfile && !user.officerProfile.isActive)) {
    return next(new AppError('This account has been deactivated.', 403))
  }

  if (expectedRole && user.role !== expectedRole.toUpperCase()) {
    return next(new AppError(`Please sign in through the ${user.role.toLowerCase()} portal.`, 403))
  }

  await db.user.update({
    where: { id: user.id },
    data: { lastLoginAt: new Date(), failedLoginAttempts: 0, lockedUntil: null },
  })

  const { accessToken, refreshToken } = await createUserSession({
    user,
    req,
    sessionTimeoutMs: policy.sessionTimeoutMs,
  })
  setRefreshCookie(req, res, refreshToken, policy.sessionTimeoutMs)

  await logAudit({
    userId: user.id, action: 'USER_LOGIN', entity: 'User', entityId: user.id,
    details: { role: user.role }, ipAddress: req.ip, userAgent: req.get('User-Agent'),
  })

  res.json({
    success: true,
    message: 'Login successful',
    data: {
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        phone: user.phone,
        avatar: user.avatar,
        officerProfile: user.officerProfile,
        citizenProfile: user.citizenProfile,
        adminProfile: user.adminProfile,
        settings: user.settings,
      },
      accessToken,
      refreshToken,
    },
  })
})

export const logout = asyncHandler(async (req, res) => {
  if (req.sessionId) {
    await db.session.updateMany({
      where: { id: req.sessionId, userId: req.user.id },
      data: { isRevoked: true },
    })
  } else {
    await db.session.updateMany({
      where: { userId: req.user.id },
      data: { isRevoked: true },
    })
  }
  clearRefreshCookie(req, res)
  await logAudit({
    userId: req.user.id, action: 'USER_LOGOUT', entity: 'User', entityId: req.user.id,
    ipAddress: req.ip, userAgent: req.get('User-Agent'),
  })
  res.json({ success: true, message: 'Logged out successfully' })
})

export const refresh = asyncHandler(async (req, res, next) => {
  const cookies = parseCookies(req.headers.cookie || '')
  const bodyToken = req.body?.refreshToken
  const usingCookie = !bodyToken && Boolean(cookies.cc_refresh)
  if (usingCookie && !validateCookieCsrf(req)) {
    return next(new AppError('Cross-site session refresh rejected.', 403))
  }
  const refreshToken = bodyToken || cookies.cc_refresh
  if (!refreshToken) {
    return next(new AppError('Refresh token is required.', 401))
  }

  let decoded
  try {
    decoded = verifyRefreshToken(refreshToken)
  } catch {
    clearRefreshCookie(req, res)
    return next(new AppError('Invalid or expired refresh token.', 401))
  }

  const session = await db.session.findFirst({
    where: { token: refreshToken, userId: decoded.userId, isRevoked: false },
  })
  if (!session || session.expiresAt < new Date()) {
    clearRefreshCookie(req, res)
    return next(new AppError('Refresh token expired or invalid.', 401))
  }

  const user = await db.user.findUnique({ where: { id: decoded.userId } })
  if (!user || !user.isActive) {
    clearRefreshCookie(req, res)
    return next(new AppError('User not found or inactive.', 401))
  }

  const policy = await getSecurityPolicy()
  const accessToken = generateAccessToken({
    userId: user.id,
    email: user.email,
    role: user.role,
    sessionId: session.id,
  })
  const newRefreshToken = generateRefreshToken({ userId: user.id, sessionId: session.id })

  await db.session.update({
    where: { id: session.id },
    data: { token: newRefreshToken, expiresAt: new Date(Date.now() + policy.sessionTimeoutMs) },
  })
  setRefreshCookie(req, res, newRefreshToken, policy.sessionTimeoutMs)

  res.json({
    success: true,
    data: { accessToken, refreshToken: newRefreshToken },
  })
})

export const me = asyncHandler(async (req, res) => {
  const user = await db.user.findUnique({
    where: { id: req.user.id },
    select: {
      id: true, email: true, name: true, role: true, phone: true, avatar: true,
      isActive: true, lastLoginAt: true, createdAt: true,
      citizenProfile: true,
      officerProfile: { include: { department: true } },
      adminProfile: true,
      settings: true,
    },
  })
  res.json({ success: true, data: { user } })
})

export const changePassword = asyncHandler(async (req, res, next) => {
  const { currentPassword, newPassword } = req.body
  const policy = await getSecurityPolicy()
  if (newPassword.length < policy.passwordMinLength) {
    return next(new AppError(`New password must be at least ${policy.passwordMinLength} characters.`, 400))
  }

  const user = await db.user.findUnique({ where: { id: req.user.id } })
  if (!user) {
    return next(new AppError('User not found.', 404))
  }
  const isValid = await bcrypt.compare(currentPassword, user.passwordHash)
  if (!isValid) {
    return next(new AppError('Current password is incorrect.', 401))
  }
  const passwordHash = await bcrypt.hash(newPassword, 10)
  await db.user.update({ where: { id: req.user.id }, data: { passwordHash } })
  await db.session.updateMany({ where: { userId: req.user.id }, data: { isRevoked: true } })
  await logAudit({
    userId: req.user.id, action: 'PASSWORD_CHANGE', entity: 'User', entityId: req.user.id,
    ipAddress: req.ip, userAgent: req.get('User-Agent'),
  })
  res.json({ success: true, message: 'Password changed successfully. Please log in again.' })
})
