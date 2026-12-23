import { AppError } from '../utils/appError.js'
import { asyncHandler } from '../utils/asyncHandler.js'
import { verifyAccessToken } from '../utils/token.js'
import { db } from '../config/db.js'

export const authenticate = asyncHandler(async (req, res, next) => {
  let token

  if (
    req.headers.authorization &&
    req.headers.authorization.startsWith('Bearer ')
  ) {
    token = req.headers.authorization.split(' ')[1]
  }

  if (!token) {
    return next(new AppError('You are not logged in. Please log in to access this resource.', 401))
  }

  let decoded
  try {
    decoded = verifyAccessToken(token)
  } catch {
    return next(new AppError('Invalid or expired authentication token. Please log in again.', 401))
  }

  if (decoded.sessionId) {
    const session = await db.session.findUnique({
      where: { id: decoded.sessionId },
      select: { id: true, userId: true, isRevoked: true, expiresAt: true },
    })
    if (!session || session.userId !== decoded.userId || session.isRevoked || session.expiresAt < new Date()) {
      return next(new AppError('Your session has expired or been revoked. Please log in again.', 401))
    }
    req.sessionId = session.id
  }

  const currentUser = await db.user.findUnique({
    where: { id: decoded.userId },
    select: {
      id: true,
      email: true,
      name: true,
      role: true,
      isActive: true,
      lastLoginAt: true,
    },
  })

  if (!currentUser) {
    return next(new AppError('The user belonging to this token no longer exists.', 401))
  }

  if (!currentUser.isActive) {
    return next(new AppError('This account has been deactivated. Please contact support.', 403))
  }

  req.user = currentUser
  next()
})

export const authorize = (...roles) => {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return next(
        new AppError('You do not have permission to perform this action.', 403)
      )
    }
    next()
  }
}

export const optionalAuth = asyncHandler(async (req, res, next) => {
  let token
  if (
    req.headers.authorization &&
    req.headers.authorization.startsWith('Bearer ')
  ) {
    token = req.headers.authorization.split(' ')[1]
  }

  if (token) {
    try {
      const decoded = verifyAccessToken(token)
      const currentUser = await db.user.findUnique({
        where: { id: decoded.userId },
        select: { id: true, email: true, name: true, role: true, isActive: true },
      })
      if (currentUser && currentUser.isActive) {
        req.user = currentUser
      }
    } catch {
      // ignore invalid token for optional auth
    }
  }
  next()
})
