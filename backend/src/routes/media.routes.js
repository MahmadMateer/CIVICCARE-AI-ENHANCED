import path from 'path'
import fs from 'fs'
import express from 'express'
import { db, isDatabaseConfigured } from '../config/db.js'
import { UPLOAD_DIR } from '../middleware/upload.middleware.js'
import { resolveSafeUploadPath } from '../utils/security.js'
import { verifyAccessToken } from '../utils/token.js'
import { AppError } from '../utils/appError.js'
import { asyncHandler } from '../utils/asyncHandler.js'

const MIME_BY_EXT = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
}

async function resolveOptionalUser(req) {
  const auth = req.headers.authorization
  if (!auth || !auth.startsWith('Bearer ')) return null
  const token = auth.slice(7).trim()
  if (!token) return null

  try {
    const decoded = verifyAccessToken(token)
    if (decoded.sessionId) {
      const session = await db.session.findUnique({
        where: { id: decoded.sessionId },
        select: { userId: true, isRevoked: true, expiresAt: true },
      })
      if (!session || session.userId !== decoded.userId || session.isRevoked || session.expiresAt < new Date()) {
        return null
      }
    }
    const user = await db.user.findUnique({
      where: { id: decoded.userId },
      select: { id: true, role: true, isActive: true, avatar: true },
    })
    return user && user.isActive ? user : null
  } catch {
    return null
  }
}

const router = express.Router()

router.get('/:filename', asyncHandler(async (req, res, next) => {
  const rawParam = req.params.filename
  let decodedName = rawParam
  try {
    decodedName = decodeURIComponent(rawParam)
  } catch {
    return next(new AppError('Invalid file path.', 400))
  }

  const safePath = resolveSafeUploadPath(UPLOAD_DIR, decodedName)
  if (!safePath) {
    return next(new AppError('Invalid file path.', 400))
  }

  const ext = path.extname(safePath).toLowerCase()
  const mime = MIME_BY_EXT[ext]
  if (!mime) {
    return next(new AppError('Unsupported media type.', 400))
  }

  if (!isDatabaseConfigured()) {
    return next(new AppError('Database is not configured. Media authorization is unavailable.', 503))
  }

  const storedUrl = `/uploads/${path.basename(safePath)}`
  const altStoredUrl = `/api/uploads/${path.basename(safePath)}`
  const urlCandidates = [storedUrl, altStoredUrl]

  // 1. Check public assets: platform_logo OR verified resolved showcase images
  const [logoRow, verifiedComplaint] = await Promise.all([
    db.systemSettings.findUnique({
      where: { key: 'platform_logo' },
      select: { value: true },
    }),
    db.complaint.findFirst({
      where: {
        status: 'RESOLVED',
        verifiedAt: { not: null },
        OR: [
          { imageUrl: { in: urlCandidates } },
          { resolutionImage: { in: urlCandidates } },
          { resolutionReportDetail: { is: { imageUrl: { in: urlCandidates } } } },
          { resolutionReportDetail: { is: { beforeImageUrl: { in: urlCandidates } } } },
          { resolutionReportDetail: { is: { afterImageUrl: { in: urlCandidates } } } },
        ],
      },
      select: { id: true },
    }),
  ])

  const isPublicLogo = logoRow && urlCandidates.includes(logoRow.value)
  const isVerifiedShowcase = Boolean(verifiedComplaint)

  if (!isPublicLogo && !isVerifiedShowcase) {
    const user = await resolveOptionalUser(req)
    if (!user) {
      return next(new AppError('Authentication required to view this file.', 401))
    }

    let authorized = user.role === 'ADMIN' || urlCandidates.includes(user.avatar)

    if (!authorized) {
      const [complaintAccess, avatarOwner] = await Promise.all([
        db.complaint.findFirst({
          where: {
            OR: [
              { imageUrl: { in: urlCandidates } },
              { resolutionImage: { in: urlCandidates } },
              { resolutionReportDetail: { is: { imageUrl: { in: urlCandidates } } } },
              { resolutionReportDetail: { is: { beforeImageUrl: { in: urlCandidates } } } },
              { resolutionReportDetail: { is: { afterImageUrl: { in: urlCandidates } } } },
              { images: { some: { imageUrl: { in: urlCandidates } } } },
            ],
            AND: [
              user.role === 'CITIZEN'
                ? { citizenId: user.id }
                : {
                    OR: [
                      { assignedOfficerId: user.id },
                      { assignment: { is: { officerId: user.id } } },
                    ],
                  },
            ],
          },
          select: { id: true },
        }),
        db.user.findFirst({
          where: { id: user.id, avatar: { in: urlCandidates } },
          select: { id: true },
        }),
      ])
      authorized = Boolean(complaintAccess || avatarOwner)
    }

    if (!authorized) {
      return next(new AppError('You do not have permission to access this file.', 403))
    }
  }

  if (!fs.existsSync(safePath)) {
    return next(new AppError('Requested file was not found.', 404))
  }

  res.setHeader('X-Content-Type-Options', 'nosniff')
  res.setHeader('Content-Type', mime)
  res.setHeader('Cache-Control', isPublicLogo ? 'public, max-age=300' : 'private, no-store')
  return res.sendFile(safePath)
}))

export default router
