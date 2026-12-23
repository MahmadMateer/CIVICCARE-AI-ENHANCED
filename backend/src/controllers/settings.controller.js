import { AppError } from '../utils/appError.js'
import { asyncHandler } from '../utils/asyncHandler.js'
import { db } from '../config/db.js'
import { logAudit } from '../services/audit.service.js'
import bcrypt from 'bcryptjs'
import { isValidUuid } from '../utils/security.js'

export const getSettings = asyncHandler(async (req, res) => {
  let settings = await db.userSettings.findUnique({ where: { userId: req.user.id } })
  if (!settings) {
    settings = await db.userSettings.create({ data: { userId: req.user.id } })
  }
  const user = await db.user.findUnique({
    where: { id: req.user.id },
    select: {
      id: true,
      name: true,
      email: true,
      phone: true,
      avatar: true,
      role: true,
      createdAt: true,
      lastLoginAt: true,
      citizenProfile: true,
      officerProfile: { include: { department: true } },
      adminProfile: true,
    },
  })
  res.json({ success: true, data: { settings, user } })
})

export const updateSettings = asyncHandler(async (req, res) => {
  const {
    theme,
    language,
    fontSize,
    sidebarCollapsed,
    emailNotifications,
    inAppNotifications,
    pushNotifications,
    complaintSubmissionNotifications,
    departmentAssignmentNotifications,
    inProgressNotifications,
    resolutionNotifications,
  } = req.body

  const settings = await db.userSettings.upsert({
    where: { userId: req.user.id },
    update: {
      ...(theme !== undefined && { theme }),
      ...(language !== undefined && { language }),
      ...(fontSize !== undefined && { fontSize }),
      ...(sidebarCollapsed !== undefined && { sidebarCollapsed }),
      ...(emailNotifications !== undefined && { emailNotifications }),
      ...(inAppNotifications !== undefined && { inAppNotifications }),
      ...(pushNotifications !== undefined && { pushNotifications }),
      ...(complaintSubmissionNotifications !== undefined && { complaintSubmissionNotifications }),
      ...(departmentAssignmentNotifications !== undefined && { departmentAssignmentNotifications }),
      ...(inProgressNotifications !== undefined && { inProgressNotifications }),
      ...(resolutionNotifications !== undefined && { resolutionNotifications }),
    },
    create: {
      userId: req.user.id,
      theme: theme || 'system',
      language: language || 'en',
      fontSize: fontSize || 'medium',
      sidebarCollapsed: Boolean(sidebarCollapsed),
    },
  })

  await logAudit({
    userId: req.user.id,
    action: 'SETTINGS_UPDATE',
    entity: 'UserSettings',
    entityId: settings.id,
    ipAddress: req.ip,
    userAgent: req.get('User-Agent'),
  })

  res.json({ success: true, message: 'Settings updated successfully', data: { settings } })
})

export const updateProfile = asyncHandler(async (req, res, next) => {
  const { name, email, phone, address, city, state, pincode } = req.body
  const updateData = {}
  if (name) updateData.name = name
  if (phone !== undefined) updateData.phone = phone || null

  if (email && email !== req.user.email) {
    if (req.user.role === 'OFFICER') {
      return next(new AppError('Officers cannot change their official email address. Contact an administrator.', 403))
    }
    const normalizedEmail = email.toLowerCase()
    const existing = await db.user.findUnique({ where: { email: normalizedEmail } })
    if (existing && existing.id !== req.user.id) {
      return next(new AppError('This email address is already in use.', 409))
    }
    updateData.email = normalizedEmail
  }

  const user = await db.user.update({
    where: { id: req.user.id },
    data: updateData,
    select: { id: true, name: true, email: true, phone: true, avatar: true, role: true },
  })

  if (req.user.role === 'CITIZEN' && (address !== undefined || city !== undefined || state !== undefined || pincode !== undefined)) {
    await db.citizenProfile.upsert({
      where: { userId: req.user.id },
      update: {
        ...(address !== undefined && { address }),
        ...(city !== undefined && { city }),
        ...(state !== undefined && { state }),
        ...(pincode !== undefined && { pincode }),
      },
      create: { userId: req.user.id, address, city, state, pincode },
    })
  }

  await logAudit({
    userId: req.user.id,
    action: 'PROFILE_UPDATE',
    entity: 'User',
    entityId: user.id,
    ipAddress: req.ip,
    userAgent: req.get('User-Agent'),
  })

  res.json({
    success: true,
    message: 'Profile updated successfully',
    data: { user },
  })
})

export const uploadAvatar = asyncHandler(async (req, res, next) => {
  if (!req.file) {
    return next(new AppError('Please upload a profile image file.', 400))
  }
  const avatarUrl = `/uploads/${req.file.filename}`
  const user = await db.user.update({
    where: { id: req.user.id },
    data: { avatar: avatarUrl },
    select: { id: true, name: true, email: true, phone: true, avatar: true, role: true },
  })
  await logAudit({
    userId: req.user.id,
    action: 'AVATAR_UPDATE',
    entity: 'User',
    entityId: req.user.id,
    ipAddress: req.ip,
    userAgent: req.get('User-Agent'),
  })
  res.json({ success: true, message: 'Profile photo updated', data: { user, avatar: avatarUrl } })
})

export const deleteAccount = asyncHandler(async (req, res, next) => {
  const { password, confirm } = req.body
  if (confirm !== 'DELETE_MY_ACCOUNT') {
    return next(new AppError('Please type DELETE_MY_ACCOUNT to confirm deletion.', 400))
  }
  if (req.user.role !== 'CITIZEN') {
    return next(new AppError('Only citizen accounts can be self-deleted. Contact an administrator.', 403))
  }

  const user = await db.user.findUnique({ where: { id: req.user.id } })
  if (!user) {
    return next(new AppError('User not found.', 404))
  }

  const isValid = await bcrypt.compare(password || '', user.passwordHash)
  if (!isValid) {
    return next(new AppError('Password is incorrect.', 401))
  }

  await logAudit({
    userId: null,
    action: 'ACCOUNT_DELETE',
    entity: 'User',
    entityId: user.id,
    details: { role: user.role },
    ipAddress: req.ip,
    userAgent: req.get('User-Agent'),
  })

  await db.session.updateMany({ where: { userId: req.user.id }, data: { isRevoked: true } })
  await db.user.delete({ where: { id: req.user.id } })

  res.json({ success: true, message: 'Account deleted successfully' })
})

export const getSessions = asyncHandler(async (req, res) => {
  const sessions = await db.session.findMany({
    where: { userId: req.user.id, isRevoked: false, expiresAt: { gt: new Date() } },
    select: { id: true, ipAddress: true, userAgent: true, createdAt: true, expiresAt: true },
    orderBy: { createdAt: 'desc' },
  })
  const formatted = sessions.map((s) => ({
    ...s,
    isCurrent: s.id === req.sessionId,
  }))
  res.json({ success: true, data: { sessions: formatted } })
})

export const revokeSession = asyncHandler(async (req, res, next) => {
  const { sessionId } = req.params
  if (!isValidUuid(sessionId)) {
    return next(new AppError('Invalid session identifier.', 400))
  }
  await db.session.updateMany({
    where: { id: sessionId, userId: req.user.id },
    data: { isRevoked: true },
  })
  res.json({ success: true, message: 'Session revoked' })
})

export const revokeAllSessions = asyncHandler(async (req, res) => {
  await db.session.updateMany({
    where: { userId: req.user.id, isRevoked: false },
    data: { isRevoked: true },
  })
  await logAudit({
    userId: req.user.id,
    action: 'SESSIONS_REVOKE_ALL',
    entity: 'Session',
    entityId: req.user.id,
    ipAddress: req.ip,
    userAgent: req.get('User-Agent'),
  })
  res.json({ success: true, message: 'Logged out from all sessions' })
})
